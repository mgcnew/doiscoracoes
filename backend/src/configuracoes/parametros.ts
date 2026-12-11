import { z } from 'zod';
import type { Kysely } from 'kysely';
import { pode, temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import { CANAIS } from '../catalogo/catalogo.ts';
import type { Db } from '../db/index.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra, semPermissao } from '../erros.ts';
import { parametro } from '../pedidos/pedidos.ts';

/**
 * Parâmetros da seção 6 que ainda não tinham tela (CFG-001). Os sensíveis (taxa de serviço,
 * limite e categorias do caixa, bandeiras de vale) só os proprietários alteram; os do dia a dia
 * (mesas, motivos de recusa, atraso da cozinha), também quem tem "Alterar configurações do dia a dia" (D-06).
 */

export function exigirProprietario(ator: Ator, mensagem: string): void {
  if (!temAcessoTotal(ator.perfil)) throw semPermissao(mensagem);
}

export function exigirDiaADia(ator: Ator): void {
  if (!pode(ator, 'cfg_dia_a_dia')) throw semPermissao('Você não tem permissão para alterar esta configuração');
}

/** Grava o parâmetro com auditoria (antes e depois). */
export async function gravarParametro(trx: Kysely<Database>, ator: Ator, chave: string, valor: unknown): Promise<void> {
  const antes = await parametro(trx, chave, null);
  await trx
    .insertInto('parametro')
    .values({ chave, valor: JSON.stringify(valor) })
    .onConflict((oc) => oc.column('chave').doUpdateSet({ valor: JSON.stringify(valor), atualizado_em: new Date() }))
    .execute();
  await registrarAuditoria(trx, { autor_id: ator.id, acao: `parametro.${chave}`, entidade: 'parametro', entidade_id: chave, antes: antes as never, depois: valor as never });
}

/** MES-003: o desenho de cada mesa no mapa; sem registro, quadrada de 4 lugares. */
export const formatoMesaSchema = z.object({ formato: z.enum(['redonda', 'quadrada', 'retangular']), lugares: z.union([z.literal(2), z.literal(4), z.literal(6), z.literal(8)]) });
export type FormatoMesa = z.infer<typeof formatoMesaSchema>;
export const FORMATO_PADRAO: FormatoMesa = { formato: 'quadrada', lugares: 4 };
export const formatosDasMesas = (db: Kysely<Database>) => parametro<Record<string, FormatoMesa>>(db, 'mesas_formato', {});

export async function parametrosGerais(db: Kysely<Database>) {
  const [percentual, canais, limite, categorias, mesas, motivos, bandeiras, atraso, protecao, aviso, formatos] = await Promise.all([
    parametro(db, 'servico_percentual_centesimos', 1000),
    parametro<string[]>(db, 'servico_canais', ['salao']),
    parametro(db, 'despesa_limite_aviso_centavos', 15_000),
    parametro<string[]>(db, 'categorias_despesa', ['Outros']),
    parametro(db, 'mesas_quantidade', 12),
    parametro<string[]>(db, 'motivos_recusa', []),
    parametro<string[]>(db, 'vale_bandeiras', []),
    parametro(db, 'cozinha_atraso_minutos', 12),
    parametro(db, 'estoque_protecao_cardapio', true),
    parametro(db, 'validade_aviso_dias', 3),
    formatosDasMesas(db),
  ]);
  return {
    servico: { percentualCentesimos: percentual, canais },
    caixa: { limiteDespesaCentavos: limite, categorias },
    salao: { mesas, motivosRecusa: motivos, atrasoCozinhaMinutos: atraso, formatos },
    pagamento: { bandeirasVale: bandeiras },
    estoque: { protecaoCardapio: protecao, avisoValidadeDias: aviso },
  };
}

const lista = z
  .array(z.string().trim().min(1).max(80))
  .min(1)
  .transform((l) => [...new Set(l)]);

/** FIN-003, FIN-068: percentual da taxa de serviço e canais em que ela vale. */
export async function definirServico(db: Db, ator: Ator, entrada: unknown): Promise<void> {
  exigirProprietario(ator, 'Só os proprietários mudam a taxa de serviço');
  const d = z.object({ percentualCentesimos: z.number().int().min(0).max(3000), canais: z.array(z.enum(CANAIS)) }).parse(entrada);
  await db.transaction().execute(async (trx) => {
    await gravarParametro(trx, ator, 'servico_percentual_centesimos', d.percentualCentesimos);
    await gravarParametro(trx, ator, 'servico_canais', [...new Set(d.canais)]);
  });
}

/** FIN-010: limite que só avisa na despesa paga pelo caixa, e as categorias dessas despesas. */
export async function definirCaixa(db: Db, ator: Ator, entrada: unknown): Promise<void> {
  exigirProprietario(ator, 'Só os proprietários mudam as regras do caixa');
  const d = z.object({ limiteDespesaCentavos: z.number().int().min(0), categorias: lista }).parse(entrada);
  await db.transaction().execute(async (trx) => {
    await gravarParametro(trx, ator, 'despesa_limite_aviso_centavos', d.limiteDespesaCentavos);
    await gravarParametro(trx, ator, 'categorias_despesa', d.categorias);
  });
}

/** Salão: quantidade de mesas do mapa e motivos de recusa oferecidos no quadro. Do dia a dia. */
export async function definirSalao(db: Db, ator: Ator, entrada: unknown): Promise<void> {
  exigirDiaADia(ator);
  const d = z
    .object({
      mesas: z.number().int().min(1).max(200),
      motivosRecusa: lista,
      atrasoCozinhaMinutos: z.number().int().min(1).max(120).optional(),
      // MES-003: formato e lugares de cada mesa ("7": { formato, lugares }).
      formatos: z.record(z.string().regex(/^\d{1,3}$/), formatoMesaSchema).optional(),
    })
    .parse(entrada);
  await db.transaction().execute(async (trx) => {
    // Mesa com conta aberta não pode sumir do mapa.
    const maior = await trx.selectFrom('comanda').select((eb) => eb.fn.max('mesa').as('m')).where('fechada_em', 'is', null).executeTakeFirst();
    const ocupada = Number(maior?.m ?? 0);
    if (d.mesas < ocupada) throw new ErroDeRegra('mesa_ocupada', `A mesa ${ocupada} está com a conta aberta; feche-a antes de diminuir para ${d.mesas} mesas`, 409);
    await gravarParametro(trx, ator, 'mesas_quantidade', d.mesas);
    await gravarParametro(trx, ator, 'motivos_recusa', d.motivosRecusa);
    if (d.atrasoCozinhaMinutos !== undefined) await gravarParametro(trx, ator, 'cozinha_atraso_minutos', d.atrasoCozinhaMinutos);
    if (d.formatos) {
      // Só as mesas do mapa e só o que foge do padrão.
      const formatos = Object.fromEntries(
        Object.entries(d.formatos).filter(([n, f]) => Number(n) >= 1 && Number(n) <= d.mesas && (f.formato !== FORMATO_PADRAO.formato || f.lugares !== FORMATO_PADRAO.lugares)),
      );
      await gravarParametro(trx, ator, 'mesas_formato', formatos);
    }
  });
}

/** C-Q02, PAG-002: bandeiras de vale aceitas. Parâmetro financeiro: só os proprietários. */
export async function definirPagamento(db: Db, ator: Ator, entrada: unknown): Promise<void> {
  exigirProprietario(ator, 'Só os proprietários mudam as formas de pagamento');
  const d = z.object({ bandeirasVale: z.array(z.string().trim().min(1).max(40).regex(/^[^:]+$/, 'Bandeira sem dois-pontos')).transform((l) => [...new Set(l)]) }).parse(entrada);
  await db.transaction().execute(async (trx) => gravarParametro(trx, ator, 'vale_bandeiras', d.bandeirasVale));
}

/** C-Q11, FIN-024: proteção do cardápio público e antecedência do aviso de validade. Só os proprietários. */
export async function definirEstoque(db: Db, ator: Ator, entrada: unknown): Promise<void> {
  exigirProprietario(ator, 'Só os proprietários mudam as regras do estoque');
  const d = z.object({ protecaoCardapio: z.boolean(), avisoValidadeDias: z.number().int().min(0).max(60) }).parse(entrada);
  await db.transaction().execute(async (trx) => {
    await gravarParametro(trx, ator, 'estoque_protecao_cardapio', d.protecaoCardapio);
    await gravarParametro(trx, ator, 'validade_aviso_dias', d.avisoValidadeDias);
  });
}
