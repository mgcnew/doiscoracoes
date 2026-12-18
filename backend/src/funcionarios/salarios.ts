import { sql, type Kysely } from 'kysely';
import { registrarAuditoria } from '../auditoria.ts';
import { horaLocal } from '../catalogo/preco.ts';
import type { Database, Periodicidade } from '../db/schema.ts';
import { mesSeguinte } from '../financeiro/parcelas.ts';

/**
 * FUN-002: salário vira conta a pagar. Cada pagamento previsto é uma conta com o valor cheio,
 * na categoria "Funcionários", vencendo no dia. Não é folha: nada de INSS, FGTS, 13º ou férias.
 */

export const CATEGORIA_SALARIO = 'Funcionários';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const somarDias = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const diaDaSemana = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();

/** Último dia que as contas de salário cobrem: o fim do mês seguinte ao de hoje. */
export function horizonte(hoje: string): string {
  const [a, m] = hoje.split('-').map(Number) as [number, number];
  return somarDias(mesSeguinte(a, m, 1, 2), -1);
}

/**
 * Datas de pagamento entre `de` e `ate` (inclusive). Mensal e quinzenal: dias do mês; dia que não
 * existe no mês (31 em novembro) vira o último dia. Semanal: dia da semana (0 = domingo).
 */
export function datasDePagamento(periodicidade: Periodicidade, dias: number[], de: string, ate: string): string[] {
  if (periodicidade === 'diario') return []; // A diária entra no acerto de entregas.
  const datas: string[] = [];
  if (periodicidade === 'semanal') {
    const alvo = dias[0] ?? 5;
    let d = somarDias(de, (alvo - diaDaSemana(de) + 7) % 7);
    for (; d <= ate; d = somarDias(d, 7)) datas.push(d);
    return datas;
  }
  const [a, m] = de.split('-').map(Number) as [number, number];
  for (let k = 0; ; k++) {
    const primeiro = mesSeguinte(a, m, 1, k);
    if (primeiro > ate) break;
    const [aa, mm] = primeiro.split('-').map(Number) as [number, number];
    for (const dia of [...dias].sort((x, y) => x - y)) {
      const d = mesSeguinte(aa, mm, dia, 0);
      if (d >= de && d <= ate && !datas.includes(d)) datas.push(d);
    }
  }
  return datas;
}

/** "Salário de dezembro", "1ª quinzena de dezembro", "Semana de 11/12". */
export function descricaoDoPagamento(periodicidade: Periodicidade, data: string, dias: number[]): string {
  if (periodicidade === 'diario') return 'Diária de entrega';
  const mes = MESES[Number(data.slice(5, 7)) - 1] ?? '';
  if (periodicidade === 'mensal') return `Salário de ${mes}`;
  if (periodicidade === 'quinzenal') {
    const primeiraQuinzena = Number(data.slice(8, 10)) <= Math.min(...dias);
    return `${primeiraQuinzena ? '1ª' : '2ª'} quinzena de ${mes}`;
  }
  return `Semana de ${data.slice(8, 10)}/${data.slice(5, 7)}`;
}

/**
 * Cria as contas de salário que faltam, de hoje até o horizonte, para cada funcionário ativo com
 * salário. Idempotente: uma conta por funcionário e vencimento (índice único). Não volta ao passado,
 * não passa do desligamento e respeita a admissão.
 */
export async function gerarContasDeSalario(db: Kysely<Database>, instante = new Date(), apenas?: string): Promise<number> {
  const hoje = horaLocal(instante).data;
  const ate = horizonte(hoje);
  let q = db
    .selectFrom('funcionario_ficha as f')
    .innerJoin('pessoa as p', 'p.id', 'f.pessoa_id')
    .select(['f.pessoa_id', 'p.nome', 'f.salario_centavos', 'f.periodicidade', 'f.dias', 'f.admissao', 'f.desligamento', 'f.atualizada_por'])
    .where('p.ativo', '=', true)
    .where('f.periodicidade', 'is not', null);
  if (apenas) q = q.where('f.pessoa_id', '=', apenas);
  const fichas = await q.execute();
  let criadas = 0;
  for (const f of fichas) {
    if (!f.periodicidade || !f.salario_centavos || !f.dias || !f.atualizada_por) continue;
    const de = f.admissao && f.admissao > hoje ? f.admissao : hoje;
    const fim = f.desligamento && f.desligamento < ate ? f.desligamento : ate;
    for (const vencimento of datasDePagamento(f.periodicidade, f.dias, de, fim)) {
      const r = await db
        .insertInto('conta_pagar')
        .values({
          fornecedor: f.nome,
          descricao: descricaoDoPagamento(f.periodicidade, vencimento, f.dias),
          categoria: CATEGORIA_SALARIO,
          valor_centavos: f.salario_centavos,
          vencimento,
          grupo_id: crypto.randomUUID(),
          criada_por: f.atualizada_por,
          funcionario_id: f.pessoa_id,
        })
        .onConflict((oc) => oc.columns(['funcionario_id', 'vencimento']).where('funcionario_id', 'is not', null).where('cancelada_em', 'is', null).doNothing())
        .returning('id')
        .executeTakeFirst();
      if (r) criadas++;
    }
  }
  return criadas;
}

/**
 * Salário, periodicidade ou desligamento mudou: as contas futuras ainda sem pagamento são canceladas
 * (com motivo, ficam no histórico) e geradas de novo. As já pagas, mesmo em parte, não mudam.
 */
export async function reprogramarSalario(trx: Kysely<Database>, pessoaId: string, autorId: string, motivo: string, instante = new Date()): Promise<void> {
  const hoje = horaLocal(instante).data;
  const futuras = await trx
    .selectFrom('conta_pagar as c')
    .select('c.id')
    .where('c.funcionario_id', '=', pessoaId)
    .where('c.cancelada_em', 'is', null)
    .where('c.vencimento', '>=', hoje)
    .where((eb) => eb.not(eb.exists(eb.selectFrom('conta_pagar_pagamento as pg').select('pg.id').whereRef('pg.conta_pagar_id', '=', 'c.id'))))
    .execute();
  if (futuras.length) {
    await trx
      .updateTable('conta_pagar')
      .set({ cancelada_em: instante, cancelada_por: autorId, motivo_cancelamento: motivo })
      .where('id', 'in', futuras.map((c) => c.id))
      .execute();
    await registrarAuditoria(trx, { autor_id: autorId, acao: 'salario.reprogramar', entidade: 'pessoa', entidade_id: pessoaId, motivo, antes: { contas: futuras.map((c) => c.id) } });
  }
  await gerarContasDeSalario(trx, instante, pessoaId);
}

/** Próximas contas de salário de um funcionário, para a ficha. */
export async function proximasContasDeSalario(db: Kysely<Database>, pessoaId: string, instante = new Date()) {
  const hoje = horaLocal(instante).data;
  return db
    .selectFrom('conta_pagar as c')
    .select(['c.id', 'c.vencimento', 'c.descricao', 'c.valor_centavos', sql<number>`coalesce((select sum(valor_centavos) from conta_pagar_pagamento where conta_pagar_id = c.id), 0)::int`.as('pago')])
    .where('c.funcionario_id', '=', pessoaId)
    .where('c.cancelada_em', 'is', null)
    .where('c.vencimento', '>=', somarDias(hoje, -31))
    .orderBy('c.vencimento')
    .limit(8)
    .execute();
}
