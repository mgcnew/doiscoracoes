import type { Kysely } from 'kysely';
import { z } from 'zod';
import { temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra, semPermissao } from '../erros.ts';
import { parametro } from '../pedidos/pedidos.ts';

/** EST-02: valor-base até `kmBase` e adicional por km excedente, arredondado para cima. */
export const regraSchema = z.object({
  baseCentavos: z.number().int().min(0),
  kmBase: z.number().min(0),
  porKmCentavos: z.number().int().min(0),
  /** Acima disso não entrega. */
  maxKm: z.number().positive(),
  /** Endereço do restaurante, de onde a rota parte. */
  origem: z.string().trim().default(''),
  /** CLI-004: cidades onde entrega; vazio, não há controle por cidade. */
  cidades: z.array(z.string().trim().min(1)).max(20).default([]),
});
export type RegraEntrega = z.output<typeof regraSchema>;

export function taxaPelaDistancia(metros: number, r: Pick<RegraEntrega, 'baseCentavos' | 'kmBase' | 'porKmCentavos'>): number {
  const km = metros / 1000;
  const excedente = Math.max(0, Math.ceil(km - r.kmBase - 1e-9));
  return r.baseCentavos + excedente * r.porKmCentavos;
}

/** Quem calcula a distância de carro. Sem chave, não há cálculo e vale a taxa manual (FIN-040). */
export type CalculaRota = (origem: string, destino: string) => Promise<{ metros: number }>;

/**
 * Google Distance Matrix (EST-02). A chave fica na variável GOOGLE_MAPS_CHAVE do servidor.
 * Falha de rede, endereço não encontrado ou cota estourada viram erro, e a equipe informa a taxa.
 */
export function rotaGoogle(chave: string, fetcher: typeof fetch = fetch): CalculaRota {
  return async (origem, destino) => {
    const url = new URL('https://maps.googleapis.com/maps/api/distancematrix/json');
    url.search = new URLSearchParams({ origins: origem, destinations: destino, mode: 'driving', language: 'pt-BR', region: 'br', key: chave }).toString();
    const res = await fetcher(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`Google respondeu ${res.status}`);
    const json = (await res.json()) as { status: string; rows?: Array<{ elements?: Array<{ status: string; distance?: { value: number } }> }> };
    const el = json.rows?.[0]?.elements?.[0];
    if (json.status !== 'OK' || el?.status !== 'OK' || !el.distance) throw new Error(`Rota não encontrada (${el?.status ?? json.status})`);
    return { metros: el.distance.value };
  };
}

export function rotaDoAmbiente(env: NodeJS.ProcessEnv = process.env): CalculaRota | null {
  return env.GOOGLE_MAPS_CHAVE ? rotaGoogle(env.GOOGLE_MAPS_CHAVE) : null;
}

const PADRAO: RegraEntrega = { baseCentavos: 800, kmBase: 3, porKmCentavos: 150, maxKm: 8, origem: '', cidades: [] };

/** Comparação de cidade sem acento, maiúscula nem espaços sobrando. */
const chaveCidade = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');

/** CLI-004: a cidade é atendida? Sem cidade configurada (ou sem cidade informada), não há controle. */
export function cidadeAtendida(regra: RegraEntrega, cidade: string | null | undefined): boolean {
  if (!cidade || regra.cidades.length === 0) return true;
  return regra.cidades.some((c) => chaveCidade(c) === chaveCidade(cidade));
}

/** O ponto de referência vai para o entregador, não para o cálculo da rota. */
export const enderecoParaRota = (endereco: string) => endereco.replace(/\s*\(Ref\.:[^)]*\)\s*$/, '').trim();

export async function regraDeEntrega(db: Kysely<Database>): Promise<RegraEntrega> {
  return regraSchema.parse(await parametro(db, 'entrega_regra', PADRAO));
}

export type ResultadoTaxa =
  | { tipo: 'rota'; metros: number; taxa: number }
  | { tipo: 'fora_da_area'; metros: number }
  | { tipo: 'fora_da_cidade'; cidade: string }
  | { tipo: 'manual'; motivo: string };

/**
 * Calcula a taxa pelo endereço. Sem chave, sem origem configurada ou com falha do Google, devolve
 * `manual` com o motivo: a equipe informa o valor (FIN-040). Nunca inventa uma taxa.
 */
export async function calcularTaxaEntrega(db: Kysely<Database>, endereco: string, rota: CalculaRota | null = rotaDoAmbiente(), cidade?: string | null): Promise<ResultadoTaxa> {
  const regra = await regraDeEntrega(db);
  if (cidade && !cidadeAtendida(regra, cidade)) return { tipo: 'fora_da_cidade', cidade };
  if (!rota) return { tipo: 'manual', motivo: 'Cálculo pela rota desligado (sem chave do Google)' };
  if (!regra.origem) return { tipo: 'manual', motivo: 'Endereço do restaurante não configurado' };
  try {
    const { metros } = await rota(regra.origem, enderecoParaRota(endereco));
    if (metros / 1000 > regra.maxKm) return { tipo: 'fora_da_area', metros };
    return { tipo: 'rota', metros, taxa: taxaPelaDistancia(metros, regra) };
  } catch (e) {
    return { tipo: 'manual', motivo: `Falha no cálculo da rota: ${e instanceof Error ? e.message : 'erro'}` };
  }
}

/** EST-02, D-06: valor-base, por km, origem e distância máxima são dos proprietários. */
export async function definirRegraDeEntrega(db: Db, ator: Ator, entrada: z.input<typeof regraSchema>): Promise<RegraEntrega> {
  if (!temAcessoTotal(ator.perfil)) throw semPermissao('Só os proprietários mudam a taxa de entrega');
  const r = regraSchema.parse(entrada);
  if (r.maxKm < r.kmBase) throw new ErroDeRegra('dados_invalidos', 'A distância máxima precisa ser maior que a da taxa base');
  await db.transaction().execute(async (trx) => {
    const antes = await parametro(trx, 'entrega_regra', null);
    await trx
      .insertInto('parametro')
      .values({ chave: 'entrega_regra', valor: JSON.stringify(r) })
      .onConflict((oc) => oc.column('chave').doUpdateSet({ valor: JSON.stringify(r), atualizado_em: new Date() }))
      .execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'parametro.entrega_regra', entidade: 'parametro', entidade_id: 'entrega_regra', antes, depois: r });
  });
  return r;
}
