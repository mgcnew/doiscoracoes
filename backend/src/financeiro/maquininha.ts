import type { Kysely } from 'kysely';
import { z } from 'zod';
import { pode, temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import { horaLocal } from '../catalogo/preco.ts';
import type { Db } from '../db/index.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra, naoEncontrado, semPermissao } from '../erros.ts';
import { parametro } from '../pedidos/pedidos.ts';

/**
 * FIN-066: taxa em centésimos de ponto (250 = 2,5%) e prazo em dias; os dois opcionais. Chaves:
 * `credito`, `debito`, `pix`, `vale` (taxa geral do vale) e `vale:<bandeira>` (PAG-002).
 */
export type TaxasMaquininha = Partial<Record<string, { taxa?: number | null; prazoDias?: number | null }>>;

export interface Recebivel {
  /** "pagamento:<id>" ou "repasse:<id>". */
  id: string;
  meio: 'credito' | 'debito' | 'vale' | 'pix';
  /** Vale: a bandeira, quando informada. */
  bandeira: string | null;
  origem: string;
  valor: number;
  /** Valor menos a taxa configurada; sem taxa, o valor cheio (FIN-066). */
  esperado: number;
  vendidoEm: Date;
  /** Sem prazo configurado, não há data prevista nem atraso. */
  previstoPara: string | null;
  atrasado: boolean;
}

const exigirVer = (ator: Ator) => {
  if (!pode(ator, 'fin_ver')) throw semPermissao('Você não tem acesso ao financeiro');
};

const somarDias = (iso: string, dias: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);

/**
 * FIN-015, C-Q02: cada venda passada na maquininha (crédito, débito, vale, Pix na maquininha, e o
 * Pix que o entregador repassou por ela) é um recebível até a conciliação. Desfeita, sai da lista.
 */
export async function recebiveis(db: Kysely<Database>, instante = new Date()): Promise<Recebivel[]> {
  const taxas = await parametro<TaxasMaquininha>(db, 'maquininha_taxas', {});
  const hoje = horaLocal(instante).data;
  const pags = await db
    .selectFrom('pagamento as pg')
    .leftJoin('comanda', 'comanda.id', 'pg.comanda_id')
    .leftJoin('pedido', 'pedido.id', 'pg.pedido_id')
    .select(['pg.id', 'pg.meio', 'pg.bandeira', 'pg.valor_centavos', 'pg.ocorrido_em', 'comanda.mesa', 'pedido.numero'])
    .where('pg.destino', '=', 'maquininha')
    .where('pg.reverte_id', 'is', null)
    .where((eb) => eb.not(eb.exists(eb.selectFrom('pagamento as r').select('r.id').whereRef('r.reverte_id', '=', 'pg.id'))))
    .where((eb) => eb.not(eb.exists(eb.selectFrom('conciliacao_item as ci').select('ci.conciliacao_id').whereRef('ci.pagamento_id', '=', 'pg.id'))))
    .orderBy('pg.ocorrido_em')
    .execute();
  const reps = await db
    .selectFrom('repasse_entregador as r')
    .innerJoin('pessoa', 'pessoa.id', 'r.entregador_id')
    .select(['r.id', 'r.valor_centavos', 'r.ocorrido_em', 'pessoa.nome'])
    .where('r.meio', '=', 'maquininha')
    .where((eb) => eb.not(eb.exists(eb.selectFrom('conciliacao_item as ci').select('ci.conciliacao_id').whereRef('ci.repasse_id', '=', 'r.id'))))
    .orderBy('r.ocorrido_em')
    .execute();
  const montar = (id: string, meio: Recebivel['meio'], origem: string, valor: number, em: Date, bandeira: string | null = null): Recebivel => {
    // Vale com bandeira: a taxa dela; sem taxa própria (ou sem bandeira), a taxa geral do vale.
    const cfg = (bandeira ? taxas[`vale:${bandeira}`] : undefined) ?? taxas[meio] ?? {};
    const desconto = cfg.taxa ? Math.round((valor * cfg.taxa) / 10_000) : 0;
    const previsto = cfg.prazoDias != null ? somarDias(horaLocal(em).data, cfg.prazoDias) : null;
    return { id, meio, bandeira, origem, valor, esperado: valor - desconto, vendidoEm: em, previstoPara: previsto, atrasado: !!previsto && previsto < hoje };
  };
  return [
    ...pags.map((p) => montar(`pagamento:${p.id}`, p.meio as Recebivel['meio'], p.mesa != null ? `Mesa ${p.mesa}` : `Pedido #${p.numero}`, p.valor_centavos, p.ocorrido_em, p.bandeira)),
    ...reps.map((r) => montar(`repasse:${r.id}`, 'pix', `Repasse de ${r.nome}`, r.valor_centavos, r.ocorrido_em)),
  ].sort((a, b) => a.vendidoEm.getTime() - b.vendidoEm.getTime());
}

export async function listarRecebiveis(db: Kysely<Database>, ator: Ator) {
  exigirVer(ator);
  const conciliacoes = await db
    .selectFrom('conciliacao_maquininha as c')
    .innerJoin('conta_financeira as cf', 'cf.id', 'c.conta_destino_id')
    .innerJoin('pessoa', 'pessoa.id', 'c.autor_id')
    .select(['c.id', 'c.esperado_centavos', 'c.creditado_centavos', 'c.taxa_centavos', 'c.creditado_em', 'c.referencia', 'cf.nome as conta', 'pessoa.nome as autor'])
    .orderBy('c.lancado_em', 'desc')
    .limit(20)
    .execute();
  return {
    recebiveis: await recebiveis(db),
    taxas: await parametro<TaxasMaquininha>(db, 'maquininha_taxas', {}),
    conciliacoes: conciliacoes.map((c) => ({ id: c.id, esperado: c.esperado_centavos, creditado: c.creditado_centavos, taxa: c.taxa_centavos, creditadoEm: c.creditado_em, referencia: c.referencia, conta: c.conta, autor: c.autor })),
  };
}

export const conciliacaoSchema = z.object({
  chave: z.string().trim().min(8).max(100),
  itens: z.array(z.string().regex(/^(pagamento|repasse):[0-9a-f-]{36}$/)).min(1),
  creditado: z.number().int().min(0),
  creditadoEm: z.iso.date(),
  contaDestinoId: z.uuid(),
  referencia: z.string().trim().nullish().transform((v) => v || null),
});

/**
 * Conciliação do repasse da operadora (FIN-015, FIN-066): baixa os recebíveis escolhidos, sem
 * lançar a venda de novo. A diferença entre o esperado e o creditado é despesa de taxa da operadora.
 */
export async function conciliar(db: Db, ator: Ator, entrada: z.input<typeof conciliacaoSchema>, instante = new Date()) {
  exigirVer(ator);
  const d = conciliacaoSchema.parse(entrada);
  return db.transaction().execute(async (trx) => {
    const existente = await trx.selectFrom('conciliacao_maquininha').select('id').where('chave', '=', d.chave).executeTakeFirst();
    if (existente) return existente;
    // Uma conciliação de cada vez: o mesmo recebível não entra em duas.
    await trx.selectFrom('conta_financeira').select('id').where('recebe_maquininha', '=', true).forUpdate().execute();
    const destino = await trx.selectFrom('conta_financeira').select('id').where('id', '=', d.contaDestinoId).executeTakeFirst();
    if (!destino) throw naoEncontrado('Conta');
    const abertos = new Map((await recebiveis(trx, instante)).map((r) => [r.id, r]));
    const escolhidos = [...new Set(d.itens)].map((id) => abertos.get(id));
    if (escolhidos.some((r) => !r)) throw new ErroDeRegra('recebivel_invalido', 'Um dos valores já foi conciliado ou foi desfeito', 409);
    const lista = escolhidos as Recebivel[];
    const esperado = lista.reduce((t, r) => t + r.esperado, 0);
    const bruto = lista.reduce((t, r) => t + r.valor, 0);
    if (d.creditado > bruto) throw new ErroDeRegra('creditado_maior', 'O creditado passa do valor das vendas escolhidas: confira a seleção', 409);
    // A taxa da operadora é tudo o que faltou em relação ao valor bruto das vendas.
    const { id } = await trx
      .insertInto('conciliacao_maquininha')
      .values({ chave: d.chave, conta_destino_id: destino.id, esperado_centavos: bruto, creditado_centavos: d.creditado, taxa_centavos: bruto - d.creditado, creditado_em: d.creditadoEm, referencia: d.referencia, autor_id: ator.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    await trx
      .insertInto('conciliacao_item')
      .values(
        lista.map((r) => {
          const [tipo, ref] = r.id.split(':') as ['pagamento' | 'repasse', string];
          return { conciliacao_id: id, pagamento_id: tipo === 'pagamento' ? ref : null, repasse_id: tipo === 'repasse' ? ref : null, valor_centavos: r.valor, esperado_centavos: r.esperado };
        }),
      )
      .execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'maquininha.conciliar', entidade: 'conciliacao_maquininha', entidade_id: id, depois: { ...d, bruto, esperado, taxa: bruto - d.creditado } });
    return { id };
  });
}

export const taxasSchema = z.record(
  z.string().regex(/^(credito|debito|pix|vale)$|^vale:[^:]{1,40}$/, 'Meio da maquininha desconhecido'),
  z.object({ taxa: z.number().int().min(0).max(10_000).nullish(), prazoDias: z.number().int().min(0).max(120).nullish() }),
);

/** FIN-066: parâmetro sensível, só dos proprietários. */
export async function definirTaxas(db: Db, ator: Ator, entrada: z.input<typeof taxasSchema>): Promise<void> {
  if (!temAcessoTotal(ator.perfil)) throw semPermissao('Só os proprietários mudam as taxas da maquininha');
  const d = taxasSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    const antes = await parametro(trx, 'maquininha_taxas', {});
    await trx
      .insertInto('parametro')
      .values({ chave: 'maquininha_taxas', valor: JSON.stringify(d) })
      .onConflict((oc) => oc.column('chave').doUpdateSet({ valor: JSON.stringify(d), atualizado_em: new Date() }))
      .execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'parametro.maquininha_taxas', entidade: 'parametro', entidade_id: 'maquininha_taxas', antes, depois: d });
  });
}
