import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { Kysely, Transaction } from 'kysely';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra, semPermissao } from '../erros.ts';
import { pessoaNaSessao, buscarPessoa, carregarAtor, type PessoaComPermissoes } from './pessoas.ts';
import { pode, type Ator } from './permissoes.ts';
import { conferirPin, formatoPin, gerarPin, hashPin, pinFraco } from './pin.ts';

/** Limites do acesso por PIN. Vêm da configuração; os testes usam valores próprios. */
export interface ParametrosAcesso {
  /** Duração máxima de uma sessão; cobre um turno inteiro. */
  sessaoHoras: number;
  /** Erros seguidos de PIN antes de bloquear a pessoa (D-11). */
  tentativas: number;
  bloqueioMinutos: number;
}

export interface SessaoAberta {
  token: string;
  expiraEm: Date;
  pessoa: PessoaComPermissoes;
  trocaPinObrigatoria: boolean;
}

/** Sessão válida, já com quem está agindo. */
export interface SessaoAtual {
  id: string;
  ator: Ator;
  trocaPinObrigatoria: boolean;
}

const pinSchema = z.string().regex(formatoPin, 'O código tem 4 números');

const codigoErrado = () => new ErroDeRegra('codigo_errado', 'Código errado', 401);

/** Pessoas que podem entrar: ativas e com acesso. A lista não sai do servidor (EST-11). */
export async function pessoasParaEntrar(db: Kysely<Database>) {
  return db
    .selectFrom('pessoa')
    .select(['id', 'nome', 'apelido', 'cargo', 'perfil'])
    .where('ativo', '=', true)
    .where('acesso', '=', true)
    .orderBy('nome')
    .execute();
}

export const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Entrada pelo nome digitado (EST-11): vale o nome ou o apelido, sem diferença de acento e
 * maiúscula. O cadastro não deixa repetir; se ainda assim servir para duas pessoas, não entra.
 */
export async function pessoaPeloNome(db: Kysely<Database>, nome: string): Promise<string | null> {
  const alvo = semAcento(nome);
  if (!alvo) return null;
  const pessoas = await pessoasParaEntrar(db);
  const achadas = pessoas.filter((p) => semAcento(p.nome) === alvo || (p.apelido && semAcento(p.apelido) === alvo));
  return achadas.length === 1 ? (achadas[0]?.id ?? null) : null;
}

/**
 * Confere o PIN e abre uma sessão. Depois de `tentativas` erros seguidos a pessoa fica
 * bloqueada por `bloqueioMinutos`; um proprietário pode liberar antes redefinindo o PIN.
 */
export async function entrar(
  db: Db,
  params: ParametrosAcesso,
  pessoaId: string,
  pin: string,
  agora = new Date(),
): Promise<SessaoAberta> {
  if (!z.uuid().safeParse(pessoaId).success || !formatoPin.test(pin)) throw codigoErrado();

  const resultado = await db.transaction().execute(async (trx) => {
    const conferido = await conferirCodigo(trx, params, pessoaId, pin, agora);
    if (!conferido.ok) return { erro: conferido.erro };
    const p = conferido.pessoa;
    const token = randomBytes(32).toString('base64url');
    const expiraEm = new Date(agora.getTime() + params.sessaoHoras * 3_600_000);
    const { id } = await trx
      .insertInto('sessao')
      .values({ token_hash: hashToken(token), pessoa_id: p.id, expira_em: expiraEm })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: p.id, acao: 'acesso.entrar', entidade: 'sessao', entidade_id: id });
    return { token, expiraEm, pessoa: await pessoaNaSessao(trx, p.id, agora), trocaPinObrigatoria: p.pin_provisorio };
  });

  // O erro sai depois do commit, para a contagem de tentativas ficar gravada.
  if ('erro' in resultado) throw resultado.erro;
  return resultado;
}

/**
 * Confere o código de uma pessoa dentro de uma transação: erros seguidos contam e bloqueiam como
 * na entrada; acertar zera a contagem. Serve à entrada e às autorizações (INT-005 d).
 */
async function conferirCodigo(trx: Kysely<Database>, params: ParametrosAcesso, pessoaId: string, pin: string, agora: Date) {
  const p = await trx
    .selectFrom('pessoa')
    .select(['id', 'nome', 'perfil', 'ativo', 'pin_hash', 'pin_provisorio', 'tentativas_falhas', 'bloqueado_ate'])
    .where('id', '=', pessoaId)
    .forUpdate()
    .executeTakeFirst();
  // Pessoa inexistente, desativada ou sem PIN: a mesma resposta de código errado.
  if (!p || !p.ativo || !p.pin_hash) return { ok: false as const, erro: codigoErrado() };
  if (p.bloqueado_ate && p.bloqueado_ate > agora) return { ok: false as const, erro: bloqueada(p.bloqueado_ate) };

  if (!(await conferirPin(pin, p.pin_hash))) {
    const falhas = p.tentativas_falhas + 1;
    const bloquear = falhas >= params.tentativas;
    const ate = new Date(agora.getTime() + params.bloqueioMinutos * 60_000);
    await trx
      .updateTable('pessoa')
      .set({ tentativas_falhas: bloquear ? 0 : falhas, bloqueado_ate: bloquear ? ate : null })
      .where('id', '=', p.id)
      .execute();
    if (bloquear) {
      await registrarAuditoria(trx, { acao: 'acesso.bloquear', entidade: 'pessoa', entidade_id: p.id, motivo: `${falhas} códigos errados` });
      return { ok: false as const, erro: bloqueada(ate) };
    }
    return { ok: false as const, erro: codigoErrado() };
  }

  await trx.updateTable('pessoa').set({ tentativas_falhas: 0, bloqueado_ate: null }).where('id', '=', p.id).execute();
  return { ok: true as const, pessoa: p };
}

/**
 * INT-005 (d): um proprietário autoriza, com o próprio nome e código, ligar ou desligar o modo PDV
 * do aparelho em que outra pessoa está. Não troca quem está no aparelho nem abre sessão; os erros
 * contam nas tentativas do proprietário, como na entrada. Fica nos logs: quem mudou e quem autorizou.
 */
export async function autorizarModoPdv(db: Db, params: ParametrosAcesso, ator: Ator, d: { nome: string; pin: string; ligar: boolean }, agora = new Date()): Promise<{ autorizadoPor: string }> {
  const pessoaId = (await pessoaPeloNome(db, d.nome)) ?? '';
  if (!z.uuid().safeParse(pessoaId).success || !formatoPin.test(d.pin)) throw codigoErrado();
  const resultado = await db.transaction().execute(async (trx) => {
    const conferido = await conferirCodigo(trx, params, pessoaId, d.pin, agora);
    if (!conferido.ok) return { erro: conferido.erro };
    const p = conferido.pessoa;
    if (p.perfil !== 'proprietario') return { erro: new ErroDeRegra('so_proprietario', 'Só um proprietário autoriza o modo PDV', 403) };
    await registrarAuditoria(trx, {
      autor_id: ator.id,
      autorizador_id: p.id,
      acao: d.ligar ? 'aparelho.modo_pdv_ligado' : 'aparelho.modo_pdv_desligado',
      entidade: 'aparelho',
      entidade_id: 'modo_pdv',
      depois: { modoPdv: d.ligar },
    });
    return { autorizadoPor: p.nome };
  });
  if ('erro' in resultado) throw resultado.erro;
  return resultado;
}

/** Lê a sessão do token. Expirada, encerrada ou de pessoa desativada não vale. */
export async function sessaoDoToken(db: Kysely<Database>, token: string, agora = new Date()): Promise<SessaoAtual | null> {
  const s = await db
    .selectFrom('sessao')
    .innerJoin('pessoa', 'pessoa.id', 'sessao.pessoa_id')
    .select(['sessao.id', 'sessao.pessoa_id', 'pessoa.pin_provisorio'])
    .where('sessao.token_hash', '=', hashToken(token))
    .where('sessao.encerrada_em', 'is', null)
    .where('sessao.expira_em', '>', agora)
    .where('pessoa.ativo', '=', true)
    .executeTakeFirst();
  if (!s) return null;
  return { id: s.id, ator: await carregarAtor(db, s.pessoa_id, agora), trocaPinObrigatoria: s.pin_provisorio };
}

export async function sair(db: Kysely<Database>, sessaoId: string): Promise<void> {
  await db.updateTable('sessao').set({ encerrada_em: new Date() }).where('id', '=', sessaoId).where('encerrada_em', 'is', null).execute();
}

/** A própria pessoa troca o PIN. Obrigatório no primeiro acesso e depois de uma redefinição (D-11). */
export async function trocarPin(db: Db, sessao: SessaoAtual, pinAtual: string, pinNovo: string): Promise<void> {
  pinSchema.parse(pinAtual);
  pinSchema.parse(pinNovo);
  if (pinNovo === pinAtual) throw new ErroDeRegra('pin_repetido', 'O código novo precisa ser diferente do atual');
  if (pinFraco(pinNovo)) throw new ErroDeRegra('pin_fraco', 'Escolha um código sem números todos iguais ou em sequência');

  await db.transaction().execute(async (trx) => {
    const p = await trx
      .selectFrom('pessoa')
      .select(['pin_hash'])
      .where('id', '=', sessao.ator.id)
      .forUpdate()
      .executeTakeFirstOrThrow();
    if (!p.pin_hash || !(await conferirPin(pinAtual, p.pin_hash))) throw codigoErrado();
    await trx
      .updateTable('pessoa')
      .set({ pin_hash: await hashPin(pinNovo), pin_provisorio: false, atualizado_em: new Date() })
      .where('id', '=', sessao.ator.id)
      .execute();
    // As outras sessões da pessoa caem; esta continua.
    await encerrarSessoes(trx, sessao.ator.id, sessao.id);
    await registrarAuditoria(trx, { autor_id: sessao.ator.id, acao: 'acesso.trocar_pin', entidade: 'pessoa', entidade_id: sessao.ator.id });
  });
}

/**
 * Proprietário gera um PIN provisório novo para alguém (reset autorizado, D-11).
 * Desbloqueia a pessoa e derruba as sessões dela. O PIN só aparece nesta resposta.
 */
export async function redefinirPin(db: Db, ator: Ator, pessoaId: string, motivo: string): Promise<string> {
  if (!pode(ator, 'gerir_equipe')) throw semPermissao('Só os proprietários redefinem códigos de acesso');
  const motivoValido = z.string().trim().min(1).parse(motivo);
  const pin = gerarPin();
  await db.transaction().execute(async (trx) => {
    await buscarPessoa(trx, pessoaId);
    await trx
      .updateTable('pessoa')
      .set({ pin_hash: await hashPin(pin), pin_provisorio: true, tentativas_falhas: 0, bloqueado_ate: null, atualizado_em: new Date() })
      .where('id', '=', pessoaId)
      .execute();
    await encerrarSessoes(trx, pessoaId);
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'acesso.redefinir_pin', entidade: 'pessoa', entidade_id: pessoaId, motivo: motivoValido });
  });
  return pin;
}

/** Gera e grava o PIN inicial de quem acabou de ser cadastrado. */
export async function definirPinInicial(trx: Transaction<Database>, pessoaId: string): Promise<string> {
  const pin = gerarPin();
  await trx.updateTable('pessoa').set({ pin_hash: await hashPin(pin), pin_provisorio: true }).where('id', '=', pessoaId).execute();
  return pin;
}

export async function encerrarSessoes(trx: Kysely<Database>, pessoaId: string, exceto?: string): Promise<void> {
  let q = trx.updateTable('sessao').set({ encerrada_em: new Date() }).where('pessoa_id', '=', pessoaId).where('encerrada_em', 'is', null);
  if (exceto) q = q.where('id', '!=', exceto);
  await q.execute();
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}

function bloqueada(ate: Date): ErroDeRegra {
  const hora = ate.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  return new ErroDeRegra('bloqueado', `Muitos códigos errados. Tente de novo às ${hora} ou peça a um proprietário para redefinir`, 423);
}
