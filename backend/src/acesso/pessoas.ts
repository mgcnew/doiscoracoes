import { z } from 'zod';
import { sql, type Kysely, type Transaction } from 'kysely';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import type { Database, Pessoa } from '../db/schema.ts';
import { ErroDeRegra, naoEncontrado, semPermissao } from '../erros.ts';
import { definirPinInicial, encerrarSessoes } from './sessao.ts';
import {
  PADRAO_DO_PERFIL,
  PERFIS,
  PERMISSOES,
  TELAS_INICIAIS,
  normalizarPermissoes,
  pode,
  temAcessoTotal,
  type Ator,
  type Perfil,
  type Permissao,
  type TelaInicial,
} from './permissoes.ts';

/** Pessoa como a API devolve: dados do cadastro e permissões efetivas. */
export interface PessoaComPermissoes {
  id: string;
  nome: string;
  apelido: string | null;
  cargo: string;
  perfil: Perfil;
  telaInicial: TelaInicial | null;
  celular: string | null;
  ativo: boolean;
  acessoTotal: boolean;
  permissoes: Permissao[];
}

export interface PessoaCriada {
  pessoa: PessoaComPermissoes;
  pinInicial: string;
}

const texto = z.string().trim().min(1);
const opcional = z.string().trim().min(1).nullish().transform((v) => v ?? null);

export const novaPessoaSchema = z.object({
  nome: texto,
  apelido: opcional,
  cargo: texto,
  perfil: z.enum(PERFIS),
  telaInicial: z.enum(TELAS_INICIAIS).optional(),
  celular: opcional,
  /** Sem isto, a pessoa recebe o padrão do perfil-base. */
  permissoes: z.array(z.enum(PERMISSOES)).optional(),
});
export type NovaPessoa = z.input<typeof novaPessoaSchema>;

export const alteracaoPessoaSchema = z
  .object({
    nome: texto,
    apelido: opcional,
    cargo: texto,
    perfil: z.enum(PERFIS),
    telaInicial: z.enum(TELAS_INICIAIS).nullable(),
    celular: opcional,
    permissoes: z.array(z.enum(PERMISSOES)),
  })
  .partial();
export type AlteracaoPessoa = z.input<typeof alteracaoPessoaSchema>;

/** Carrega quem está agindo. Pessoa inativa não age. */
export async function carregarAtor(db: Kysely<Database>, id: string): Promise<Ator> {
  const pessoa = await db.selectFrom('pessoa').select(['id', 'perfil', 'ativo']).where('id', '=', id).executeTakeFirst();
  if (!pessoa || !pessoa.ativo) throw semPermissao('Acesso desativado');
  const perms = await db.selectFrom('pessoa_permissao').select('permissao').where('pessoa_id', '=', id).execute();
  return { id: pessoa.id, perfil: pessoa.perfil, permissoes: new Set(perms.map((p) => p.permissao)) };
}

export async function buscarPessoa(db: Kysely<Database>, id: string): Promise<PessoaComPermissoes> {
  const pessoa = await db.selectFrom('pessoa').selectAll().where('id', '=', id).executeTakeFirst();
  if (!pessoa) throw naoEncontrado('Pessoa');
  const perms = await db.selectFrom('pessoa_permissao').select('permissao').where('pessoa_id', '=', id).execute();
  return apresentar(pessoa, perms.map((p) => p.permissao));
}

export async function listarPessoas(db: Kysely<Database>): Promise<PessoaComPermissoes[]> {
  const pessoas = await db.selectFrom('pessoa').selectAll().orderBy('ativo', 'desc').orderBy('nome').execute();
  const perms = await db.selectFrom('pessoa_permissao').selectAll().execute();
  return pessoas.map((p) =>
    apresentar(
      p,
      perms.filter((x) => x.pessoa_id === p.id).map((x) => x.permissao),
    ),
  );
}

/**
 * Cria a primeira conta com acesso total, na instalação. Só funciona com o banco sem
 * nenhuma conta assim; depois disso a equipe é cadastrada pelos proprietários (EST-06).
 */
export async function criarPrimeiroProprietario(
  db: Db,
  dados: { nome: string; cargo?: string; celular?: string },
): Promise<PessoaCriada> {
  return db.transaction().execute(async (trx) => {
    await travarContasComAcessoTotal(trx);
    const existentes = await contasAtivasComAcessoTotal(trx);
    if (existentes.length > 0) {
      throw new ErroDeRegra('ja_instalado', 'Já existe conta com acesso total; cadastre a equipe pela tela de Funcionários', 409);
    }
    const dadosValidos = novaPessoaSchema.parse({ ...dados, cargo: dados.cargo ?? 'Proprietário', perfil: 'proprietario' });
    const id = await inserir(trx, dadosValidos);
    const pinInicial = await definirPinInicial(trx, id);
    const pessoa = await buscarPessoa(trx, id);
    await registrarAuditoria(trx, { acao: 'pessoa.criar_primeiro_proprietario', entidade: 'pessoa', entidade_id: id, depois: pessoa });
    return { pessoa, pinInicial };
  });
}

/** Cadastra e gera o PIN inicial (D-11), que só aparece nesta resposta para ser entregue à pessoa. */
export async function criarPessoa(db: Db, ator: Ator, entrada: NovaPessoa): Promise<PessoaCriada> {
  exigirGestaoDaEquipe(ator);
  const dados = novaPessoaSchema.parse(entrada);
  return db.transaction().execute(async (trx) => {
    const id = await inserir(trx, dados);
    const pinInicial = await definirPinInicial(trx, id);
    const pessoa = await buscarPessoa(trx, id);
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'pessoa.criar', entidade: 'pessoa', entidade_id: id, depois: pessoa });
    return { pessoa, pinInicial };
  });
}

/**
 * Altera cadastro, perfil, tela inicial e permissões. Trocar o perfil recomeça as permissões
 * pelo padrão do novo perfil, a menos que a mesma chamada informe outras.
 */
export async function alterarPessoa(db: Db, ator: Ator, id: string, entrada: AlteracaoPessoa): Promise<PessoaComPermissoes> {
  exigirGestaoDaEquipe(ator);
  const mudancas = alteracaoPessoaSchema.parse(entrada);
  return db.transaction().execute(async (trx) => {
    const antes = await buscarPessoa(trx, id);
    const perfil = mudancas.perfil ?? antes.perfil;
    const perdeAcessoTotal = antes.acessoTotal && antes.ativo && !temAcessoTotal(perfil);
    if (perdeAcessoTotal) await impedirRemoverUltimaContaComAcessoTotal(trx, id);

    const trocouPerfil = perfil !== antes.perfil;
    const telaInicial = perfil === 'atendente' ? (mudancas.telaInicial ?? antes.telaInicial ?? 'mesas') : null;
    if (perfil !== 'atendente' && mudancas.telaInicial) {
      throw new ErroDeRegra('tela_inicial_invalida', 'Só atendentes e garçons escolhem a tela inicial');
    }

    await trx
      .updateTable('pessoa')
      .set({
        nome: mudancas.nome ?? antes.nome,
        apelido: mudancas.apelido === undefined ? antes.apelido : mudancas.apelido,
        cargo: mudancas.cargo ?? antes.cargo,
        celular: mudancas.celular === undefined ? antes.celular : mudancas.celular,
        perfil,
        tela_inicial: telaInicial,
        atualizado_em: new Date(),
      })
      .where('id', '=', id)
      .execute();

    if (mudancas.permissoes || trocouPerfil) {
      await gravarPermissoes(trx, id, perfil, mudancas.permissoes);
    }

    const depois = await buscarPessoa(trx, id);
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'pessoa.alterar', entidade: 'pessoa', entidade_id: id, antes, depois });
    return depois;
  });
}

/** Desativa o acesso. Não apaga: a pessoa tem histórico de pedidos, caixa e acertos. */
export async function desativarPessoa(db: Db, ator: Ator, id: string, motivo: string): Promise<PessoaComPermissoes> {
  exigirGestaoDaEquipe(ator);
  const motivoValido = texto.parse(motivo);
  return db.transaction().execute(async (trx) => {
    const antes = await buscarPessoa(trx, id);
    if (!antes.ativo) return antes;
    if (antes.acessoTotal) await impedirRemoverUltimaContaComAcessoTotal(trx, id);
    await trx.updateTable('pessoa').set({ ativo: false, atualizado_em: new Date() }).where('id', '=', id).execute();
    await encerrarSessoes(trx, id);
    const depois = await buscarPessoa(trx, id);
    await registrarAuditoria(trx, {
      autor_id: ator.id,
      acao: 'pessoa.desativar',
      entidade: 'pessoa',
      entidade_id: id,
      motivo: motivoValido,
      antes,
      depois,
    });
    return depois;
  });
}

export async function reativarPessoa(db: Db, ator: Ator, id: string): Promise<PessoaComPermissoes> {
  exigirGestaoDaEquipe(ator);
  return db.transaction().execute(async (trx) => {
    const antes = await buscarPessoa(trx, id);
    if (antes.ativo) return antes;
    await trx.updateTable('pessoa').set({ ativo: true, atualizado_em: new Date() }).where('id', '=', id).execute();
    const depois = await buscarPessoa(trx, id);
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'pessoa.reativar', entidade: 'pessoa', entidade_id: id, antes, depois });
    return depois;
  });
}

function exigirGestaoDaEquipe(ator: Ator): void {
  if (!pode(ator, 'gerir_equipe')) throw semPermissao('Só os proprietários cadastram a equipe e alteram permissões');
}

async function inserir(trx: Transaction<Database>, dados: z.output<typeof novaPessoaSchema>): Promise<string> {
  if (dados.perfil !== 'atendente' && dados.telaInicial) {
    throw new ErroDeRegra('tela_inicial_invalida', 'Só atendentes e garçons escolhem a tela inicial');
  }
  const { id } = await trx
    .insertInto('pessoa')
    .values({
      nome: dados.nome,
      apelido: dados.apelido,
      cargo: dados.cargo,
      perfil: dados.perfil,
      tela_inicial: dados.perfil === 'atendente' ? (dados.telaInicial ?? 'mesas') : null,
      celular: dados.celular,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  await gravarPermissoes(trx, id, dados.perfil, dados.permissoes);
  return id;
}

async function gravarPermissoes(trx: Transaction<Database>, id: string, perfil: Perfil, escolhidas?: Permissao[]): Promise<void> {
  const base = escolhidas ?? (temAcessoTotal(perfil) ? [] : PADRAO_DO_PERFIL[perfil]);
  const finais = normalizarPermissoes(perfil, base);
  await trx.deleteFrom('pessoa_permissao').where('pessoa_id', '=', id).execute();
  if (finais.length) {
    await trx.insertInto('pessoa_permissao').values(finais.map((permissao) => ({ pessoa_id: id, permissao }))).execute();
  }
}

/**
 * EST-06: o sistema impede remover ou rebaixar a última conta com acesso total.
 * As contas ficam travadas até o fim da transação, para duas mudanças ao mesmo tempo
 * não deixarem o sistema sem ninguém.
 */
async function impedirRemoverUltimaContaComAcessoTotal(trx: Transaction<Database>, saindo: string): Promise<void> {
  await travarContasComAcessoTotal(trx);
  const restantes = (await contasAtivasComAcessoTotal(trx)).filter((id) => id !== saindo);
  if (restantes.length === 0) {
    throw new ErroDeRegra('ultima_conta_acesso_total', 'Esta é a última conta com acesso total; ela não pode ser desativada nem rebaixada', 409);
  }
}

async function travarContasComAcessoTotal(trx: Transaction<Database>): Promise<void> {
  // Trava fixa da transação: serializa quem cria, rebaixa ou desativa contas com acesso total.
  await sql`select pg_advisory_xact_lock(hashtext('pessoa.acesso_total'))`.execute(trx);
}

async function contasAtivasComAcessoTotal(trx: Transaction<Database>): Promise<string[]> {
  const rows = await trx.selectFrom('pessoa').select('id').where('perfil', '=', 'proprietario').where('ativo', '=', true).execute();
  return rows.map((r) => r.id);
}

function apresentar(p: Pessoa, permissoes: Permissao[]): PessoaComPermissoes {
  const acessoTotal = temAcessoTotal(p.perfil);
  return {
    id: p.id,
    nome: p.nome,
    apelido: p.apelido,
    cargo: p.cargo,
    perfil: p.perfil,
    telaInicial: p.tela_inicial,
    celular: p.celular,
    ativo: p.ativo,
    acessoTotal,
    permissoes: acessoTotal ? [...PERMISSOES] : PERMISSOES.filter((x) => permissoes.includes(x)),
  };
}
