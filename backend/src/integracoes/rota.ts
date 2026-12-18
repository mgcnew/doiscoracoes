import type { Kysely } from 'kysely';
import { z } from 'zod';
import { temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra, semPermissao } from '../erros.ts';
import { parametro } from '../pedidos/pedidos.ts';

/** Uma faixa vale de onde a anterior termina até `ateKm` (inclusive). */
const faixaSchema = z.object({ ateKm: z.number().positive().max(200), taxaCentavos: z.number().int().min(0) });
export type FaixaEntrega = z.output<typeof faixaSchema>;

const comuns = {
  /** Endereço do restaurante, de onde a rota parte. */
  origem: z.string().trim().default(''),
  /** CLI-004: cidades onde entrega; vazio, não há controle por cidade. */
  cidades: z.array(z.string().trim().min(1)).max(20).default([]),
};

/** Regra antiga (até 12/2026): valor-base até `kmBase` e adicional por km excedente iniciado. */
const regraAntigaSchema = z.object({ baseCentavos: z.number().int().min(0), kmBase: z.number().min(0), porKmCentavos: z.number().int().min(0), maxKm: z.number().positive(), ...comuns });

const km3 = (n: number) => Math.round(n * 1000) / 1000;

/** Converte a regra antiga em faixas que cobram exatamente o mesmo em qualquer distância. */
export function faixasDaRegraAntiga(r: Pick<z.output<typeof regraAntigaSchema>, 'baseCentavos' | 'kmBase' | 'porKmCentavos' | 'maxKm'>): FaixaEntrega[] {
  const faixas: FaixaEntrega[] = [];
  if (r.kmBase > 0) faixas.push({ ateKm: km3(Math.min(r.kmBase, r.maxKm)), taxaCentavos: r.baseCentavos });
  for (let k = 1; km3(r.kmBase + k - 1) < r.maxKm && faixas.length < 60; k++) {
    faixas.push({ ateKm: km3(Math.min(r.kmBase + k, r.maxKm)), taxaCentavos: r.baseCentavos + k * r.porKmCentavos });
  }
  return faixas;
}

/**
 * EST-02: tabela de faixas por distância. A primeira vale de 0 até `ateKm`; cada uma seguinte, de
 * onde a anterior termina até o seu `ateKm`. Acima da última, fora da área de entrega.
 */
export const regraSchema = z.union([
  z.object({ faixas: z.array(faixaSchema).min(1).max(60), ...comuns }),
  regraAntigaSchema.transform(({ origem, cidades, ...antiga }) => ({ faixas: faixasDaRegraAntiga(antiga), origem, cidades })),
]).transform((r) => ({ ...r, faixas: [...r.faixas].sort((a, b) => a.ateKm - b.ateKm) }));
export type RegraEntrega = z.output<typeof regraSchema>;

/** Até onde entrega: o fim da última faixa. */
export const distanciaMaxima = (r: Pick<RegraEntrega, 'faixas'>) => r.faixas.at(-1)?.ateKm ?? 0;

/** A taxa da faixa em que a distância cai; `null` se passar da última (fora da área). */
export function taxaPelaDistancia(metros: number, r: Pick<RegraEntrega, 'faixas'>): number | null {
  const km = metros / 1000;
  return r.faixas.find((f) => km <= f.ateKm + 1e-9)?.taxaCentavos ?? null;
}

/** Quem calcula a distância de carro. Sem chave, não há cálculo e vale a taxa manual (FIN-040). */
export type CalculaRota = (origem: string, destino: string) => Promise<{ metros: number }>;

/**
 * Google Routes API, `computeRouteMatrix` (EST-02): a distância de carro, sem trânsito (tarifa
 * Essentials, a mais barata, com 10 mil cálculos grátis por mês). Substitui a Distance Matrix, que
 * o Google tornou legada em 03/2025 e não liga mais em projeto novo. A chave fica na variável
 * GOOGLE_MAPS_CHAVE do servidor. Falha de rede, endereço não encontrado ou cota estourada viram
 * erro, e a equipe informa a taxa (FIN-040).
 */
export function rotaGoogle(chave: string, fetcher: typeof fetch = fetch): CalculaRota {
  return async (origem, destino) => {
    const res = await fetcher('https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': chave, 'x-goog-fieldmask': 'originIndex,destinationIndex,status,condition,distanceMeters' },
      body: JSON.stringify({
        origins: [{ waypoint: { address: origem } }],
        destinations: [{ waypoint: { address: destino } }],
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_UNAWARE',
        languageCode: 'pt-BR',
        regionCode: 'BR',
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      const erro = (await res.json().catch(() => null)) as { error?: { status?: string } } | null;
      throw new Error(`Google respondeu ${res.status}${erro?.error?.status ? ` (${erro.error.status})` : ''}`);
    }
    const lista = (await res.json()) as Array<{ status?: { code?: number; message?: string }; condition?: string; distanceMeters?: number }>;
    const el = lista[0];
    if (!el || (el.status?.code ?? 0) !== 0 || el.condition !== 'ROUTE_EXISTS') throw new Error(`Rota não encontrada (${el?.condition ?? el?.status?.message ?? 'sem resposta'})`);
    return { metros: el.distanceMeters ?? 0 };
  };
}

export function rotaDoAmbiente(env: NodeJS.ProcessEnv = process.env): CalculaRota | null {
  return env.GOOGLE_MAPS_CHAVE ? rotaGoogle(env.GOOGLE_MAPS_CHAVE) : null;
}

const PADRAO = { faixas: faixasDaRegraAntiga({ baseCentavos: 800, kmBase: 3, porKmCentavos: 150, maxKm: 8 }), origem: '', cidades: [] } satisfies RegraEntrega;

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
    const taxa = taxaPelaDistancia(metros, regra);
    if (taxa === null) return { tipo: 'fora_da_area', metros };
    return { tipo: 'rota', metros, taxa };
  } catch (e) {
    return { tipo: 'manual', motivo: `Falha no cálculo da rota: ${e instanceof Error ? e.message : 'erro'}` };
  }
}

/** EST-02, D-06: faixas de distância, origem e cidades são dos proprietários. */
export async function definirRegraDeEntrega(db: Db, ator: Ator, entrada: z.input<typeof regraSchema>): Promise<RegraEntrega> {
  if (!temAcessoTotal(ator.perfil)) throw semPermissao('Só os proprietários mudam a taxa de entrega');
  const r = regraSchema.parse(entrada);
  r.faixas.forEach((f, i) => {
    const anterior = r.faixas[i - 1];
    if (anterior && f.ateKm === anterior.ateKm) throw new ErroDeRegra('dados_invalidos', `Há duas faixas até ${f.ateKm} km`);
    if (anterior && f.taxaCentavos < anterior.taxaCentavos) throw new ErroDeRegra('dados_invalidos', `A faixa até ${f.ateKm} km não pode custar menos que a anterior`);
  });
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
