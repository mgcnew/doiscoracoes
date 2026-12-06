import { sql, type Kysely } from 'kysely';
import { pode, type Ator } from '../acesso/permissoes.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra, existe } from '../erros.ts';

/**
 * Pendência do entregador por evento (FIN-044, FIN-054): cada pagamento do cliente que ficou com
 * ele, em dinheiro ou no Pix pessoal, menos o que já repassou ao restaurante. Ligada ao pedido e
 * ao período de origem. Pagamento desfeito não gera pendência.
 */
export interface Pendencia {
  pagamentoId: string;
  pedidoId: string;
  pedido: number;
  periodoId: string | null;
  meio: 'dinheiro' | 'pix';
  valor: number;
  repassado: number;
  pendente: number;
  em: Date;
}

export async function pendenciasDoEntregador(db: Kysely<Database>, entregadorId: string): Promise<Pendencia[]> {
  const linhas = await db
    .selectFrom('pagamento as pg')
    .innerJoin('pedido as pe', 'pe.id', 'pg.pedido_id')
    .leftJoin('repasse_item as ri', 'ri.pagamento_id', 'pg.id')
    .select([
      'pg.id',
      'pg.pedido_id',
      'pe.numero',
      'pe.periodo_entregador_id',
      'pg.meio',
      'pg.valor_centavos',
      'pg.ocorrido_em',
      sql<number>`coalesce(sum(ri.valor_centavos), 0)::int`.as('repassado'),
    ])
    .where('pg.destino', '=', 'entregador')
    .where('pg.entregador_id', '=', entregadorId)
    .where('pg.reverte_id', 'is', null)
    .where((eb) => eb.not(eb.exists(eb.selectFrom('pagamento as r').select('r.id').whereRef('r.reverte_id', '=', 'pg.id'))))
    .groupBy(['pg.id', 'pe.numero', 'pe.periodo_entregador_id'])
    .orderBy('pg.ocorrido_em')
    .execute();
  return linhas
    .map((l) => ({
      pagamentoId: l.id,
      pedidoId: existe(l.pedido_id, 'Pedido do pagamento'),
      pedido: l.numero,
      periodoId: l.periodo_entregador_id,
      meio: l.meio as 'dinheiro' | 'pix',
      valor: l.valor_centavos,
      repassado: l.repassado,
      pendente: l.valor_centavos - l.repassado,
      em: l.ocorrido_em,
    }))
    .filter((p) => p.pendente > 0);
}

/**
 * O período aberto do entregador para levar um pedido. Sem período, abre um agora; mas se houver
 * pendência de período anterior, recusa: o período novo precisa da ciência de um autorizado (FIN-057).
 */
export async function periodoParaDespacho(trx: Kysely<Database>, ator: Ator, entregadorId: string): Promise<string> {
  const aberto = await trx.selectFrom('periodo_entregador').select('id').where('entregador_id', '=', entregadorId).where('encerrado_em', 'is', null).executeTakeFirst();
  if (aberto) return aberto.id;
  const anteriores = (await pendenciasDoEntregador(trx, entregadorId)).reduce((t, p) => t + p.pendente, 0);
  if (anteriores > 0) {
    throw new ErroDeRegra(
      'periodo_com_pendencias',
      `Este entregador tem ${(anteriores / 100).toFixed(2).replace('.', ',')} pendentes de períodos anteriores. Inicie o período em Entregas, com a ciência de quem faz o acerto (FIN-057)`,
      409,
    );
  }
  const { id } = await trx.insertInto('periodo_entregador').values({ entregador_id: entregadorId, iniciado_por: ator.id }).returning('id').executeTakeFirstOrThrow();
  return id;
}

export const podeAcertar = (ator: Ator) => pode(ator, 'en_acerto');
