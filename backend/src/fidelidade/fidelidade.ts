import type { Kysely } from 'kysely';
import { z } from 'zod';
import { pode, type Ator } from '../acesso/permissoes.ts';
import type { Database } from '../db/schema.ts';
import { semPermissao } from '../erros.ts';

/**
 * FID-001: fidelidade colecionável, sem prêmio por enquanto (decisões do proprietário em
 * 09/12/2026). Cada pedido concluído de pelo menos R$ 40 em produtos, em qualquer canal com o
 * telefone do cliente, vale um selo; o selo conta por 1 ano. Cada selo revela um adesivo
 * surpresa da coleção de 12 (sorteado pelo próprio pedido, sempre o mesmo para ele) e os
 * adesivos ganhos ficam no álbum. Troféus: Primeira fatia, Explorador, Meio a meio mestre e
 * Fiel da casa. Tudo calculado dos pedidos: nada a guardar, nada a fraudar pela tela.
 */

export const ADESIVOS = ['forno', 'pizzaiolo', 'fatia-coracao', 'dois-coracoes', 'rolo-de-massa', 'manjericao', 'tomate', 'queijo', 'entregador', 'caixas', 'chapeu', 'pimenta'] as const;
export const MINIMO_SELO_CENTAVOS = 4000;
export const VALIDADE_SELO_DIAS = 365;

const TROFEUS = [
  { id: 'primeira-fatia', meta: 1 },
  { id: 'explorador', meta: 5 },
  { id: 'meio-a-meio', meta: 5 },
  { id: 'fiel', meta: 4 },
] as const;

export interface Fidelidade {
  /** Selos que ainda valem (últimos 12 meses). */
  selos: number;
  /** Cada adesivo ganho, do mais novo ao mais antigo. */
  adesivos: Array<{ id: (typeof ADESIVOS)[number]; pedido: number; em: string }>;
  trofeus: Array<{ id: (typeof TROFEUS)[number]['id']; progresso: number; meta: number; conquistado: boolean }>;
}

/** O adesivo do pedido: sorteado pelo id, sempre o mesmo para o mesmo pedido. */
export function adesivoDoPedido(pedidoId: string): (typeof ADESIVOS)[number] {
  let h = 0;
  for (const c of pedidoId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return ADESIVOS[h % ADESIVOS.length] ?? 'forno';
}

/** Semana (segunda a domingo) no horário de São Paulo. */
const semana = (d: Date) => Math.floor((d.getTime() - 3 * 3600_000 + 3 * 86_400_000) / (7 * 86_400_000));

export async function fidelidadeDoCliente(db: Kysely<Database>, clienteId: string, instante = new Date()): Promise<Fidelidade> {
  const pedidos = await db.selectFrom('pedido').select(['id', 'numero', 'criado_em']).where('cliente_id', '=', clienteId).where('etapa', '=', 'concluido').orderBy('criado_em', 'desc').execute();
  const itens = pedidos.length
    ? await db
        .selectFrom('pedido_item')
        .select(['pedido_id', 'quantidade', 'quantidade_cancelada', 'unitario_centavos', 'desconto_centavos', 'variacoes'])
        .where(
          'pedido_id',
          'in',
          pedidos.map((p) => p.id),
        )
        .execute()
    : [];
  const variacoes = [...new Set(itens.flatMap((i) => i.variacoes))];
  const pizzaDaVariacao = new Map(
    variacoes.length
      ? (
          await db
            .selectFrom('variacao')
            .innerJoin('produto', 'produto.id', 'variacao.produto_id')
            .select(['variacao.id', 'variacao.produto_id', 'produto.tipo'])
            .where('variacao.id', 'in', variacoes)
            .execute()
        ).map((v) => [v.id, v.tipo === 'pizza' ? v.produto_id : null] as const)
      : [],
  );

  const validos = itens.filter((i) => i.quantidade > i.quantidade_cancelada);
  const produtosDo = (id: string) => validos.filter((i) => i.pedido_id === id).reduce((t, i) => t + (i.quantidade - i.quantidade_cancelada) * (i.unitario_centavos - i.desconto_centavos), 0);
  const comSelo = pedidos.filter((p) => produtosDo(p.id) >= MINIMO_SELO_CENTAVOS);
  const desde = instante.getTime() - VALIDADE_SELO_DIAS * 86_400_000;

  const sabores = new Set(validos.flatMap((i) => i.variacoes.map((v) => pizzaDaVariacao.get(v)).filter((x): x is string => !!x)));
  const meioAMeio = validos.filter((i) => i.variacoes.length === 2).reduce((t, i) => t + i.quantidade - i.quantidade_cancelada, 0);
  // Fiel da casa: maior sequência de semanas seguidas com pedido concluído.
  const semanas = [...new Set(pedidos.map((p) => semana(p.criado_em)))].sort((a, b) => a - b);
  let melhor = 0;
  let atual = 0;
  semanas.forEach((s, i) => {
    atual = i > 0 && s === (semanas[i - 1] ?? 0) + 1 ? atual + 1 : 1;
    melhor = Math.max(melhor, atual);
  });
  const valor: Record<(typeof TROFEUS)[number]['id'], number> = { 'primeira-fatia': pedidos.length, explorador: sabores.size, 'meio-a-meio': meioAMeio, fiel: melhor };

  return {
    selos: comSelo.filter((p) => p.criado_em.getTime() >= desde).length,
    adesivos: comSelo.map((p) => ({ id: adesivoDoPedido(p.id), pedido: p.numero, em: p.criado_em.toISOString() })),
    trofeus: TROFEUS.map((t) => ({ id: t.id, meta: t.meta, progresso: Math.min(valor[t.id], t.meta), conquistado: valor[t.id] >= t.meta })),
  };
}

/**
 * Cardápio do cliente: só quem tem a chave de um pedido (guardada no celular que pediu) vê a
 * fidelidade daquele cliente. O cardápio continua sem mostrar nada pelo telefone (FIN-034).
 */
export async function fidelidadePelasChaves(db: Kysely<Database>, entrada: unknown, instante = new Date()): Promise<(Fidelidade & { nome: string }) | { nome: null }> {
  const { chaves } = z.object({ chaves: z.array(z.string().min(16).max(100)).min(1).max(30) }).parse(entrada);
  const p = await db
    .selectFrom('pedido')
    .innerJoin('cliente', 'cliente.id', 'pedido.cliente_id')
    .select(['cliente.id', 'cliente.nome'])
    .where('pedido.chave_publica', 'in', chaves)
    .orderBy('pedido.criado_em', 'desc')
    .executeTakeFirst();
  if (!p) return { nome: null };
  return { nome: p.nome.trim().split(/\s+/)[0] ?? '', ...(await fidelidadeDoCliente(db, p.id, instante)) };
}

/** Equipe: na ficha do cliente. */
export async function fidelidadeNaFicha(db: Kysely<Database>, ator: Ator, clienteId: string): Promise<Fidelidade> {
  if (!(pode(ator, 'ped_criar') || pode(ator, 'cx_proprio'))) throw semPermissao();
  return fidelidadeDoCliente(db, clienteId);
}
