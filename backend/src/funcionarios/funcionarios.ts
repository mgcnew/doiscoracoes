import { urlDaFoto } from '../arquivos/fotos.ts';
import { sql, type Kysely } from 'kysely';
import { z } from 'zod';
import { buscarPessoa, cadastrarSemAcesso, criarPessoa, desativarPessoa, exigirGestaoDaEquipe, type PessoaCadastrada } from '../acesso/pessoas.ts';
import { PERFIS, TELAS_INICIAIS, temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import { encerrarSessoes } from '../acesso/sessao.ts';
import { registrarAuditoria } from '../auditoria.ts';
import { horaLocal } from '../catalogo/preco.ts';
import type { Db } from '../db/index.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra, naoEncontrado, semPermissao } from '../erros.ts';
import { proximasContasDeSalario, reprogramarSalario } from './salarios.ts';

/**
 * Funcionários (FUN-001 a FUN-003). Nome, função e contato são vistos por quem abre a tela;
 * a ficha (dados pessoais, pagamento, salário) e os documentos, só pelos proprietários.
 */

const opcional = z
  .string()
  .trim()
  .max(300)
  .nullish()
  .transform((v) => (v ? v : null));
const data = z.iso.date().nullish().transform((v) => v ?? null);

/** CPF com os dígitos verificadores certos; guardado só com números. */
export function cpfValido(cpf: string): boolean {
  const n = cpf.replace(/\D/g, '');
  if (n.length !== 11 || /^(\d)\1{10}$/.test(n)) return false;
  const dv = (base: string, peso: number) => {
    const soma = [...base].reduce((t, d, i) => t + Number(d) * (peso - i), 0);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(n.slice(0, 9), 10) === Number(n[9]) && dv(n.slice(0, 10), 11) === Number(n[10]);
}

export const fichaSchema = z
  .object({
    cpf: opcional.refine((v) => v === null || cpfValido(v), 'CPF inválido').transform((v) => (v ? v.replace(/\D/g, '') : null)),
    rg: opcional,
    nascimento: data,
    endereco: opcional,
    contatoEmergencia: opcional,
    dadosPagamento: opcional,
    observacoes: z
      .string()
      .trim()
      .max(2000)
      .nullish()
      .transform((v) => (v ? v : null)),
    admissao: data,
    /** FUN-002: valor de cada pagamento, em centavos. */
    diariaNoite: z.number().int().positive().nullish(),
    salario: z.number().int().positive().nullish().transform((v) => v ?? null),
    periodicidade: z.enum(['mensal', 'quinzenal', 'semanal', 'diario']).nullish().transform((v) => v ?? null),
    /** Mensal: [dia]; quinzenal: [dia, dia]; semanal: [dia da semana, 0 = domingo]. */
    dias: z.array(z.number().int().min(0).max(31)).nullish().transform((v) => v ?? null),
  })
  .superRefine((f, ctx) => {
    const algum = f.salario !== null || f.periodicidade !== null;
    if (!algum) return;
    if (f.salario === null || f.periodicidade === null || !f.dias) {
      ctx.addIssue({ code: 'custom', message: 'Informe o valor, a periodicidade e o dia do pagamento', path: ['salario'] });
      return;
    }
    if (f.periodicidade === 'diario') {
      if (f.dias.length) ctx.addIssue({ code: 'custom', message: 'Diária não tem dia fixo', path: ['dias'] });
      return;
    }
    const ok =
      f.periodicidade === 'mensal'
        ? f.dias.length === 1 && f.dias.every((d) => d >= 1 && d <= 31)
        : f.periodicidade === 'quinzenal'
          ? f.dias.length === 2 && f.dias[0] !== f.dias[1] && f.dias.every((d) => d >= 1 && d <= 31)
          : f.dias.length === 1 && f.dias.every((d) => d >= 0 && d <= 6);
    if (!ok) ctx.addIssue({ code: 'custom', message: f.periodicidade === 'quinzenal' ? 'Escolha dois dias diferentes do mês' : f.periodicidade === 'semanal' ? 'Escolha o dia da semana' : 'Escolha o dia do mês', path: ['dias'] });
  });
export type Ficha = z.output<typeof fichaSchema>;

const veEquipe = (ator: Ator) => temAcessoTotal(ator.perfil) || ator.perfil === 'gerente';

/** Lista para a tela: todos, ativos e desligados. Sem os dados da ficha. */
export async function listarFuncionarios(db: Kysely<Database>, ator: Ator) {
  if (!veEquipe(ator)) throw semPermissao('Você não tem acesso à equipe');
  const dono = temAcessoTotal(ator.perfil);
  const pessoas = await db
    .selectFrom('pessoa as p')
    .leftJoin('funcionario_ficha as f', 'f.pessoa_id', 'p.id')
    .select([
      'p.id',
      'p.nome',
      'p.apelido',
      'p.cargo',
      'p.celular',
      'p.ativo',
      'p.acesso',
      'p.perfil',
      'p.foto',
      'f.admissao',
      'f.desligamento',
      'f.salario_centavos',
      'f.diaria_noite_centavos',
      'f.periodicidade',
      'f.dias',
      sql<number>`(select count(*) from funcionario_documento d where d.pessoa_id = p.id and d.arquivado_em is null)::int`.as('documentos'),
      sql<number>`coalesce((select sum(case when a.tipo in ('adiantamento', 'consumo') then a.valor_centavos else -a.valor_centavos end) from adiantamento a where a.pessoa_id = p.id), 0)::int`.as('adiantamento'),
    ])
    .orderBy('p.ativo', 'desc')
    .orderBy('p.nome')
    .execute();
  return pessoas.map((p) => ({
    id: p.id,
    nome: p.nome,
    apelido: p.apelido,
    funcao: p.cargo,
    celular: p.celular,
    ativo: p.ativo,
    acesso: p.acesso,
    perfil: p.acesso ? p.perfil : null,
    foto: urlDaFoto(p.foto),
    admissao: p.admissao,
    desligamento: p.desligamento,
    // FUN-003: salário e documentos só para os proprietários.
    ...(dono && {
      pagamento: p.periodicidade && p.salario_centavos && p.dias ? { valor: p.salario_centavos, diariaNoite: p.diaria_noite_centavos, periodicidade: p.periodicidade, dias: p.dias } : null,
      documentos: p.documentos,
      adiantamento: p.adiantamento,
    }),
  }));
}

/** Ficha completa: dados pessoais, pagamento, próximas contas de salário e adiantamentos. Só proprietários. */
export async function buscarFicha(db: Kysely<Database>, ator: Ator, pessoaId: string, instante = new Date()) {
  exigirGestaoDaEquipe(ator);
  const pessoa = await buscarPessoa(db, pessoaId);
  const f = await db.selectFrom('funcionario_ficha').selectAll().where('pessoa_id', '=', pessoaId).executeTakeFirst();
  const [contas, adiantamentos] = await Promise.all([
    proximasContasDeSalario(db, pessoaId, instante),
    db
      .selectFrom('adiantamento as a')
      .innerJoin('pessoa as autor', 'autor.id', 'a.autor_id')
      .select(['a.id', 'a.tipo', 'a.valor_centavos', 'a.motivo', 'a.origem', 'a.lancado_em', 'autor.nome as autor'])
      .where('a.pessoa_id', '=', pessoaId)
      .orderBy('a.lancado_em', 'desc')
      .limit(30)
      .execute(),
  ]);
  return {
    pessoa: { id: pessoa.id, nome: pessoa.nome, apelido: pessoa.apelido, funcao: pessoa.cargo, celular: pessoa.celular, ativo: pessoa.ativo, acesso: pessoa.acesso, perfil: pessoa.acesso ? pessoa.perfil : null, fazEntregas: pessoa.perfil === 'entregador' || !!pessoa.escala },
    ficha: {
      cpf: f?.cpf ?? null,
      rg: f?.rg ?? null,
      nascimento: f?.nascimento ?? null,
      endereco: f?.endereco ?? null,
      contatoEmergencia: f?.contato_emergencia ?? null,
      dadosPagamento: f?.dados_pagamento ?? null,
      observacoes: f?.observacoes ?? null,
      admissao: f?.admissao ?? null,
      desligamento: f?.desligamento ?? null,
      motivoDesligamento: f?.motivo_desligamento ?? null,
      salario: f?.salario_centavos ?? null,
      diariaNoite: f?.diaria_noite_centavos ?? null,
      periodicidade: f?.periodicidade ?? null,
      dias: f?.dias ?? null,
    },
    contasDeSalario: contas.map((c) => ({ id: c.id, vencimento: c.vencimento, descricao: c.descricao, valor: c.valor_centavos, pago: c.pago })),
    adiantamentos: adiantamentos.map((a) => ({ id: a.id, tipo: a.tipo, valor: a.valor_centavos, motivo: a.motivo, origem: a.origem, em: a.lancado_em, autor: a.autor })),
    saldoAdiantamento: adiantamentos.length ? (await db.selectFrom('adiantamento').select(sql<number>`coalesce(sum(case when tipo in ('adiantamento', 'consumo') then valor_centavos else -valor_centavos end), 0)::int`.as('s')).where('pessoa_id', '=', pessoaId).executeTakeFirstOrThrow()).s : 0,
  };
}

async function gravarFicha(trx: Kysely<Database>, ator: Ator, pessoaId: string, f: Ficha): Promise<void> {
  if (f.cpf) {
    const outro = await trx.selectFrom('funcionario_ficha').select('pessoa_id').where('cpf', '=', f.cpf).where('pessoa_id', '!=', pessoaId).executeTakeFirst();
    if (outro) throw new ErroDeRegra('cpf_repetido', 'Este CPF já está na ficha de outro funcionário', 409);
  }
  const valores = {
    cpf: f.cpf,
    rg: f.rg,
    nascimento: f.nascimento,
    endereco: f.endereco,
    contato_emergencia: f.contatoEmergencia,
    dados_pagamento: f.dadosPagamento,
    observacoes: f.observacoes,
    admissao: f.admissao,
    salario_centavos: f.salario,
    diaria_noite_centavos: f.periodicidade === 'diario' ? f.diariaNoite : null,
    periodicidade: f.periodicidade,
    dias: f.dias ? JSON.stringify(f.dias) : null,
    atualizada_por: ator.id,
    atualizada_em: new Date(),
  };
  await trx
    .insertInto('funcionario_ficha')
    .values({ pessoa_id: pessoaId, ...valores })
    .onConflict((oc) => oc.column('pessoa_id').doUpdateSet(valores))
    .execute();
}

/** FUN-001/002: salva a ficha. Mudou o pagamento, as contas futuras sem pagamento são refeitas. */
export async function salvarFicha(db: Db, ator: Ator, pessoaId: string, entrada: unknown, instante = new Date()) {
  exigirGestaoDaEquipe(ator);
  const f = fichaSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    const p = await trx.selectFrom('pessoa').select(['id', 'ativo']).where('id', '=', pessoaId).forUpdate().executeTakeFirst();
    if (!p) throw naoEncontrado('Funcionário');
    const antes = await trx.selectFrom('funcionario_ficha').selectAll().where('pessoa_id', '=', pessoaId).executeTakeFirst();
    await gravarFicha(trx, ator, pessoaId, f);
    const pagamentoMudou =
      (antes?.salario_centavos ?? null) !== f.salario ||
      (antes?.periodicidade ?? null) !== f.periodicidade ||
      JSON.stringify(antes?.dias ?? null) !== JSON.stringify(f.dias) ||
      (antes?.admissao ?? null) !== f.admissao;
    if (pagamentoMudou && p.ativo) await reprogramarSalario(trx, pessoaId, ator.id, 'Salário alterado na ficha', instante);
    // A ficha tem dados pessoais: a auditoria guarda o que mudou de pagamento, não o CPF nem o endereço.
    await registrarAuditoria(trx, {
      autor_id: ator.id,
      acao: 'funcionario.ficha',
      entidade: 'pessoa',
      entidade_id: pessoaId,
      antes: { salario: antes?.salario_centavos ?? null, diariaNoite: antes?.diaria_noite_centavos ?? null, periodicidade: antes?.periodicidade ?? null, dias: antes?.dias ?? null },
      depois: { salario: f.salario, diariaNoite: f.periodicidade === 'diario' ? (f.diariaNoite === undefined ? antes?.diaria_noite_centavos : f.diariaNoite) : null, periodicidade: f.periodicidade, dias: f.dias, camposPessoais: Object.entries(f).filter(([k, v]) => v !== null && !['salario', 'diariaNoite', 'periodicidade', 'dias'].includes(k)).map(([k]) => k) },
    });
  });
  return buscarFicha(db, ator, pessoaId, instante);
}

export const novoFuncionarioSchema = z
  .object({
    nome: z.string().trim().min(1),
    apelido: opcional,
    funcao: z.string().trim().min(1),
    celular: opcional,
    /** FUN-001: usa o sistema? Sem acesso, não há perfil nem PIN. */
    acesso: z.boolean(),
    perfil: z.enum(PERFIS).optional(),
    telaInicial: z.enum(TELAS_INICIAIS).optional(),
    ficha: z.unknown().optional(),
  })
  .refine((n) => !n.acesso || n.perfil, { message: 'Escolha o perfil de acesso', path: ['perfil'] });

/** Cadastra o funcionário (com ou sem acesso) e a ficha, se vier. O PIN só aparece nesta resposta. */
export async function cadastrarFuncionario(db: Db, ator: Ator, entrada: unknown, instante = new Date()): Promise<PessoaCadastrada> {
  exigirGestaoDaEquipe(ator);
  const n = novoFuncionarioSchema.parse(entrada);
  const ficha = n.ficha === undefined ? null : fichaSchema.parse(n.ficha);
  let criada: PessoaCadastrada;
  if (n.acesso && n.perfil) {
    criada = await criarPessoa(db, ator, { nome: n.nome, apelido: n.apelido, cargo: n.funcao, celular: n.celular, perfil: n.perfil, telaInicial: n.telaInicial });
  } else {
    const id = await db.transaction().execute(async (trx) => {
      const novo = await cadastrarSemAcesso(trx, { nome: n.nome, apelido: n.apelido, cargo: n.funcao, celular: n.celular });
      await registrarAuditoria(trx, { autor_id: ator.id, acao: 'pessoa.criar', entidade: 'pessoa', entidade_id: novo, depois: { nome: n.nome, cargo: n.funcao, acesso: false } });
      return novo;
    });
    criada = { pessoa: await buscarPessoa(db, id), pinInicial: null };
  }
  if (ficha) await salvarFicha(db, ator, criada.pessoa.id, ficha, instante);
  return criada;
}

/**
 * Desliga o funcionário: data e motivo na ficha, sem acesso, e as contas de salário depois da data,
 * ainda sem pagamento, são canceladas. Nada é apagado (FUN-001; retenção na seção 8, item 21).
 */
export async function desligarFuncionario(db: Db, ator: Ator, pessoaId: string, entrada: unknown, instante = new Date()) {
  exigirGestaoDaEquipe(ator);
  const d = z.object({ data: z.iso.date(), motivo: z.string().trim().min(1).max(300) }).parse(entrada);
  const pessoa = await buscarPessoa(db, pessoaId);
  if (pessoa.ativo && pessoa.acesso) await desativarPessoa(db, ator, pessoaId, `Desligamento: ${d.motivo}`);
  await db.transaction().execute(async (trx) => {
    await trx
      .insertInto('funcionario_ficha')
      .values({ pessoa_id: pessoaId, desligamento: d.data, motivo_desligamento: d.motivo, atualizada_por: ator.id })
      .onConflict((oc) => oc.column('pessoa_id').doUpdateSet({ desligamento: d.data, motivo_desligamento: d.motivo, atualizada_por: ator.id, atualizada_em: new Date() }))
      .execute();
    await trx.updateTable('pessoa').set({ ativo: false, atualizado_em: new Date() }).where('id', '=', pessoaId).execute();
    await encerrarSessoes(trx, pessoaId);
    // Contas depois do desligamento, sem pagamento, saem; as de antes continuam (o que já foi trabalhado).
    const hoje = horaLocal(instante).data;
    const corte = d.data > hoje ? d.data : hoje;
    await trx
      .updateTable('conta_pagar as c')
      .set({ cancelada_em: instante, cancelada_por: ator.id, motivo_cancelamento: `Desligamento: ${d.motivo}` })
      .where('c.funcionario_id', '=', pessoaId)
      .where('c.cancelada_em', 'is', null)
      .where('c.vencimento', '>', corte)
      .where((eb) => eb.not(eb.exists(eb.selectFrom('conta_pagar_pagamento as pg').select('pg.id').whereRef('pg.conta_pagar_id', '=', 'c.id'))))
      .execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'funcionario.desligar', entidade: 'pessoa', entidade_id: pessoaId, motivo: d.motivo, depois: { data: d.data } });
  });
  return buscarFicha(db, ator, pessoaId, instante);
}
