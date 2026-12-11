import { sql, type Kysely } from 'kysely';
import { pode, type Ator } from '../acesso/permissoes.ts';
import type { Canal, Database } from '../db/schema.ts';
import { semPermissao } from '../erros.ts';
import { periodoSchema } from './relatorios.ts';
import { inicioDoDia, somarDias, vendasEntre, type Turno } from './vendas.ts';

/**
 * REL-007 (decisões do proprietário de 11/12/2026): os relatórios abertos item por item, no
 * período escolhido. Vendas: cada venda (a mesa, uma conta só com os pedidos dela), os
 * cancelados à parte e o vendido de cada produto.
 */

const exigirFinanceiro = (ator: Ator) => {
  if (!pode(ator, 'fin_ver')) throw semPermissao('Você não tem acesso a financeiro e relatórios');
};

export const NOME_DO_MEIO: Record<string, string> = { dinheiro: 'Dinheiro', pix: 'Pix', credito: 'Cartão de crédito', debito: 'Cartão de débito', vale: 'Vale-refeição' };

export interface VendaDetalhada {
  /** A conta (mesa) ou o pedido. */
  id: string;
  numeros: number[];
  canal: Canal;
  mesa: number | null;
  /** Quando entrou no faturamento: conta fechada ou pedido concluído. */
  em: Date;
  turno: Turno;
  cliente: string | null;
  atendente: string | null;
  itens: Array<{ descricao: string; quantidade: number; total: number }>;
  desconto: number;
  entrega: number;
  valor: number;
  /** Como foi pago (com serviço e gorjeta da mesa), já sem o que foi desfeito. */
  pagamentos: Array<{ meio: string; valor: number }>;
}

export async function vendasDetalhadas(db: Kysely<Database>, ator: Ator, entrada: { de: string; ate: string }) {
  exigirFinanceiro(ator);
  const { de, ate } = periodoSchema.parse(entrada);
  const inicio = inicioDoDia(de);
  const fim = inicioDoDia(somarDias(ate, 1));
  const { vendas } = await vendasEntre(db, inicio, fim);

  // A mesa é uma conta só; os outros canais, um pedido cada.
  const grupos = new Map<string, typeof vendas>();
  for (const v of vendas) grupos.set(v.comandaId ?? v.pedidoId, [...(grupos.get(v.comandaId ?? v.pedidoId) ?? []), v]);
  const comandas = vendas.flatMap((v) => (v.comandaId ? [v.comandaId] : []));
  const pedidos = vendas.filter((v) => !v.comandaId).map((v) => v.pedidoId);
  const autores = [...new Set(vendas.flatMap((v) => (v.criadoPor ? [v.criadoPor] : [])))];
  const [pags, pessoas] = await Promise.all([
    comandas.length || pedidos.length
      ? db
          .selectFrom('pagamento')
          .select(['comanda_id', 'pedido_id', 'meio', sql<number>`sum(valor_centavos)::int`.as('valor')])
          .where((eb) => eb.or([...(comandas.length ? [eb('comanda_id', 'in', comandas)] : []), ...(pedidos.length ? [eb('pedido_id', 'in', pedidos)] : [])]))
          .groupBy(['comanda_id', 'pedido_id', 'meio'])
          .execute()
      : [],
    autores.length ? db.selectFrom('pessoa').select(['id', 'nome']).where('id', 'in', autores).execute() : [],
  ]);

  const lista: VendaDetalhada[] = [...grupos.entries()].map(([id, doGrupoVendas]) => {
    // Os pedidos da conta na ordem em que foram feitos.
    const vs = [...doGrupoVendas].sort((a, b) => a.numero - b.numero);
    const v0 = vs[0] as (typeof vs)[number];
    const doGrupo = pags.filter((p) => (v0.comandaId ? p.comanda_id === id : p.pedido_id === id) && p.valor !== 0);
    const porMeio = new Map<string, number>();
    for (const p of doGrupo) porMeio.set(p.meio, (porMeio.get(p.meio) ?? 0) + p.valor);
    return {
      id,
      numeros: vs.map((v) => v.numero),
      canal: v0.canal,
      mesa: v0.mesa,
      em: vs.reduce((m, v) => (v.concluidaEm > m ? v.concluidaEm : m), v0.concluidaEm),
      turno: v0.turno,
      cliente: vs.find((v) => v.cliente)?.cliente ?? null,
      atendente: pessoas.find((p) => p.id === v0.criadoPor)?.nome ?? null,
      itens: vs.flatMap((v) => v.itens.map((i) => ({ descricao: i.descricao, quantidade: i.quantidade, total: i.total }))),
      desconto: vs.reduce((t, v) => t + v.desconto, 0),
      entrega: vs.reduce((t, v) => t + v.entrega, 0),
      valor: vs.reduce((t, v) => t + v.valor, 0),
      pagamentos: [...porMeio.entries()].filter(([, valor]) => valor !== 0).map(([meio, valor]) => ({ meio: NOME_DO_MEIO[meio] ?? meio, valor })),
    };
  });
  lista.sort((a, b) => b.em.getTime() - a.em.getTime());

  // Cancelados e recusados feitos no período, à parte, com o motivo.
  const cancelados = await db
    .selectFrom('pedido as p')
    .leftJoin('pedido_item as i', 'i.pedido_id', 'p.id')
    .select([
      'p.id',
      'p.numero',
      'p.canal',
      'p.mesa',
      'p.etapa',
      'p.cliente_nome',
      'p.criado_em',
      sql<string | null>`coalesce(p.motivo_cancelamento, p.motivo_recusa)`.as('motivo'),
      sql<number>`coalesce(sum(i.quantidade * (i.unitario_centavos - i.desconto_centavos)), 0)::int`.as('valor'),
    ])
    .where('p.etapa', 'in', ['cancelado', 'recusado'])
    .where('p.criado_em', '>=', inicio)
    .where('p.criado_em', '<', fim)
    .groupBy('p.id')
    .orderBy('p.criado_em', 'desc')
    .execute();

  // Por produto: o meio a meio conta meio para cada sabor.
  const variacoes = [...new Set(vendas.flatMap((v) => v.itens.flatMap((i) => i.variacoes)))];
  const produtoDaVariacao = new Map(
    variacoes.length
      ? (
          await db
            .selectFrom('variacao as v')
            .innerJoin('produto as p', 'p.id', 'v.produto_id')
            .innerJoin('categoria as c', 'c.id', 'p.categoria_id')
            .select(['v.id', 'p.id as produto', 'p.nome', 'c.nome as categoria'])
            .where('v.id', 'in', variacoes)
            .execute()
        ).map((x) => [x.id, x] as const)
      : [],
  );
  const porProduto = new Map<string, { produto: string; categoria: string; quantidade: number; total: number }>();
  for (const v of vendas)
    for (const i of v.itens) {
      const sabores = i.variacoes.map((id) => produtoDaVariacao.get(id)).filter((x) => !!x);
      const partes = sabores.length ? sabores : [{ produto: i.produtoId ?? i.descricao, nome: i.descricao, categoria: 'Outros' }];
      for (const s of partes) {
        const x = porProduto.get(s.produto) ?? { produto: s.nome, categoria: s.categoria, quantidade: 0, total: 0 };
        x.quantidade += i.quantidade / partes.length;
        x.total += i.total / partes.length;
        porProduto.set(s.produto, x);
      }
    }

  return {
    vendas: lista,
    cancelados: cancelados.map((c) => ({ id: c.id, numero: c.numero, canal: c.canal, mesa: c.mesa, etapa: c.etapa, cliente: c.cliente_nome, em: c.criado_em, motivo: c.motivo, valor: c.valor })),
    produtos: [...porProduto.values()].map((x) => ({ ...x, total: Math.round(x.total) })).sort((a, b) => b.total - a.total),
  };
}

/** Na linha do tempo do pedido, o que conta a história da entrega. */
const EVENTO_DE_ENTREGA = /^(Saiu com |Voltou da rua sem entregar|Entrega passou de |Entregue$)/;

/**
 * REL-007 (f): cada entrega do período (delivery feito no período que saiu para a rua), com
 * quem levou. Se voltou e saiu de novo, ou passou para outro entregador, aparecem todos, na
 * ordem, com o motivo.
 */
export async function entregasDetalhadas(db: Kysely<Database>, ator: Ator, entrada: { de: string; ate: string }) {
  exigirFinanceiro(ator);
  const { de, ate } = periodoSchema.parse(entrada);
  const pedidos = await db
    .selectFrom('pedido as p')
    .leftJoin('pessoa as e', 'e.id', 'p.entregador_id')
    .select([
      'p.id',
      'p.numero',
      'p.etapa',
      'p.cliente_nome',
      'p.endereco',
      'p.criado_em',
      'p.concluido_em',
      'p.saiu_em',
      'p.taxa_entrega_centavos',
      'p.taxa_nova_tentativa_centavos',
      'p.taxa_calculada_centavos',
      'p.pagamento_intencao',
      'e.nome as entregador',
    ])
    .where('p.canal', '=', 'delivery')
    .where('p.saiu_em', 'is not', null)
    .where('p.criado_em', '>=', inicioDoDia(de))
    .where('p.criado_em', '<', inicioDoDia(somarDias(ate, 1)))
    .orderBy('p.criado_em', 'desc')
    .execute();
  const ids = pedidos.map((p) => p.id);
  const [eventos, itens, pags] = ids.length
    ? await Promise.all([
        db.selectFrom('pedido_evento').select(['pedido_id', 'evento', 'ocorrido_em as criado_em']).where('pedido_id', 'in', ids).orderBy('ocorrido_em').orderBy('id').execute(),
        db
          .selectFrom('pedido_item')
          .select(['pedido_id', sql<number>`sum((quantidade - quantidade_cancelada) * (unitario_centavos - desconto_centavos))::int`.as('produtos')])
          .where('pedido_id', 'in', ids)
          .groupBy('pedido_id')
          .execute(),
        db.selectFrom('pagamento').select(['pedido_id', 'meio', sql<number>`sum(valor_centavos)::int`.as('valor')]).where('pedido_id', 'in', ids).groupBy(['pedido_id', 'meio']).execute(),
      ])
    : [[], [], []];
  return {
    entregas: pedidos.map((p) => {
      const historico = eventos.filter((e) => e.pedido_id === p.id && EVENTO_DE_ENTREGA.test(e.evento)).map((e) => ({ em: e.criado_em, texto: e.evento }));
      // Quem levou: cada saída e cada troca de entregador, na ordem, sem repetir seguido.
      const levaram: string[] = [];
      for (const h of historico) {
        const nome = /^Saiu com ([^,:]+)/.exec(h.texto)?.[1] ?? / para ([^:]+):/.exec(h.texto)?.[1];
        if (nome && levaram.at(-1) !== nome.trim()) levaram.push(nome.trim());
      }
      if (!levaram.length && p.entregador) levaram.push(p.entregador);
      // O tempo é o da saída que entregou (a última).
      const saiu = p.saiu_em;
      const entrega = p.taxa_entrega_centavos + p.taxa_nova_tentativa_centavos;
      return {
        id: p.id,
        numero: p.numero,
        etapa: p.etapa,
        cliente: p.cliente_nome,
        endereco: p.endereco,
        feitoEm: p.criado_em,
        saiuEm: saiu,
        entregueEm: p.concluido_em,
        minutos: saiu && p.concluido_em ? Math.round((p.concluido_em.getTime() - saiu.getTime()) / 60_000) : null,
        entregador: p.entregador,
        levaram,
        taxa: entrega,
        remuneracao: p.taxa_calculada_centavos,
        total: (itens.find((i) => i.pedido_id === p.id)?.produtos ?? 0) + entrega,
        pagamento: pags.filter((x) => x.pedido_id === p.id && x.valor !== 0).map((x) => ({ meio: NOME_DO_MEIO[x.meio] ?? x.meio, valor: x.valor })),
        pagamentoCombinado: p.pagamento_intencao,
        historico,
      };
    }),
  };
}
