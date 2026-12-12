import type { Kysely } from 'kysely';
import { pode, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra, semPermissao } from '../erros.ts';
import type { ConteudoComanda } from '../integracoes/eventos.ts';
import { buscarConta } from '../pagamentos/pagamentos.ts';
import { avisarPedidos } from '../pedidos/avisos.ts';
import { avisarEquipe } from '../integracoes/push.ts';
import { mesas } from '../pedidos/pedidos.ts';
import { FORMATO_PADRAO, formatosDasMesas } from '../configuracoes/parametros.ts';

const hora = (d: Date) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(d).replace(':', 'h');

/**
 * O mapa do salão para a equipe: cada mesa com o total dos itens e o total com a taxa de serviço
 * (MES-002 b), se pediu a conta (pelo garçom ou pelo QR, MES-002 a) e quantos pedidos estão prontos
 * para servir.
 */
export async function mapaDoSalao(db: Kysely<Database>) {
  const lista = await mesas(db);
  const abertas = lista.filter((m) => m.comandaId).map((m) => m.comandaId as string);
  const [comandas, chamados, prontos, formatos] = await Promise.all([
    abertas.length ? db.selectFrom('comanda').select(['id', 'conta_pedida_em', 'aberta_em']).where('id', 'in', abertas).execute() : [],
    db.selectFrom('mesa_chamado').select(['mesa', 'tipo']).where('atendido_em', 'is', null).execute(),
    abertas.length ? db.selectFrom('pedido').select(['comanda_id']).where('comanda_id', 'in', abertas).where('etapa', '=', 'pronto').execute() : [],
    formatosDasMesas(db),
  ]);
  return Promise.all(
    lista.map(async (m) => {
      // MES-003: o desenho da mesa e se o cliente chamou o garçom pelo QR.
      const desenho = formatos[String(m.mesa)] ?? FORMATO_PADRAO;
      const garcom = chamados.some((c) => c.mesa === m.mesa && c.tipo === 'garcom');
      if (!m.comandaId) return { ...m, ...desenho, garcom, abertaEm: null, totalComServico: 0, contaPedida: false, prontos: 0 };
      const conta = await buscarConta(db, { tipo: 'comanda', id: m.comandaId });
      const comanda = comandas.find((c) => c.id === m.comandaId);
      return {
        ...m,
        ...desenho,
        garcom,
        abertaEm: comanda?.aberta_em ?? null,
        totalComServico: conta.total,
        contaPedida: !!comanda?.conta_pedida_em || chamados.some((c) => c.mesa === m.mesa && c.tipo === 'conta'),
        prontos: prontos.filter((p) => p.comanda_id === m.comandaId).length,
      };
    }),
  );
}

/**
 * MES-002 (a): o garçom marca que a mesa pediu a conta. A mesa fica amarela no mapa e a pré-conta
 * sai na Celark do caixa, que assim fica sabendo. Receber continua com quem tem a permissão.
 */
export async function pedirContaDaMesa(db: Db, ator: Ator, mesa: number, opcoes: { imprimirAqui?: boolean } = {}): Promise<ConteudoComanda> {
  if (!pode(ator, 'ped_criar')) throw semPermissao();
  const comanda = await db.selectFrom('comanda').select('id').where('mesa', '=', mesa).where('fechada_em', 'is', null).executeTakeFirst();
  if (!comanda) throw new ErroDeRegra('mesa_livre', `A mesa ${mesa} não tem conta aberta`);
  const conta = await buscarConta(db, { tipo: 'comanda', id: comanda.id });
  const primeiro = conta.pedidos[0];
  if (!primeiro) throw new ErroDeRegra('mesa_livre', `A mesa ${mesa} não tem pedido`);
  const agora = new Date();
  const d = conta.devido;
  const conteudo: ConteudoComanda = {
    numero: primeiro.numero,
    onde: `Mesa ${mesa}`,
    cliente: null,
    hora: hora(agora),
    itens: conta.itens.map((i) => ({ quantidade: i.quantidade, descricao: i.descricao, observacao: null, total: i.total })),
    observacao: null,
    aviso: 'PRÉ-CONTA: não é documento fiscal',
    totais: [
      { rotulo: 'Produtos', valor: d.produtos },
      ...(d.servico ? [{ rotulo: `Serviço (${conta.servico.centesimos / 100}%)`, valor: d.servico }] : []),
      { rotulo: 'Total', valor: conta.total },
      ...(conta.totalPago - conta.devolvido > 0 ? [{ rotulo: 'Já pago', valor: conta.totalPago - conta.devolvido }, { rotulo: 'Falta', valor: conta.falta }] : []),
    ],
  };
  await db.transaction().execute(async (trx) => {
    await trx.updateTable('comanda').set({ conta_pedida_em: agora, conta_pedida_por: ator.id }).where('id', '=', comanda.id).execute();
    // INT-005: pedida pelo PDV da loja, a pré-conta sai lá mesmo e não vai para a fila da Celark.
    if (!opcoes.imprimirAqui) await trx.insertInto('impressao').values({ pedido_id: primeiro.id, tipo: 'pre_conta', conteudo: JSON.stringify(conteudo) }).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'mesa.pediu_conta', entidade: 'mesa', entidade_id: String(mesa), depois: { total: conta.total, ...(opcoes.imprimirAqui && { impressaNoAparelho: true }) } });
  });
  avisarPedidos();
  avisarEquipe(db, { tipo: 'conta', mesa, total: conta.total, pedido: primeiro.numero });
  return conteudo;
}
