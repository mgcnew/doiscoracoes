import type { ColumnType, Generated, Insertable, Selectable } from 'kysely';
import type { Perfil, Permissao, TelaInicial } from '../acesso/permissoes.ts';

/** Colunas `jsonb`: grava qualquer valor serializável, lê como `unknown`. */
type Json = ColumnType<unknown, unknown, never>;

/**
 * Registro de auditoria (glossário: autor, autorizador, data e hora, motivo, antes e depois).
 * Só aceita inserção; o banco recusa UPDATE e DELETE (invariante 9).
 */
export interface AuditoriaTable {
  id: Generated<number>;
  ocorrido_em: ColumnType<Date, never, never>;
  autor_id: string | null;
  autorizador_id: string | null;
  acao: string;
  entidade: string;
  entidade_id: string | null;
  motivo: string | null;
  antes: Json | null;
  depois: Json | null;
  request_id: string | null;
}

export interface PessoaTable {
  id: Generated<string>;
  nome: string;
  apelido: string | null;
  cargo: string;
  perfil: Perfil;
  tela_inicial: TelaInicial | null;
  celular: string | null;
  ativo: Generated<boolean>;
  criado_em: ColumnType<Date, never, never>;
  atualizado_em: ColumnType<Date, never, Date>;
  pin_hash: string | null;
  pin_provisorio: Generated<boolean>;
  tentativas_falhas: Generated<number>;
  bloqueado_ate: Date | null;
}

export interface SessaoTable {
  id: Generated<string>;
  token_hash: string;
  pessoa_id: string;
  criada_em: ColumnType<Date, never, never>;
  expira_em: Date;
  encerrada_em: Date | null;
}

export interface PessoaPermissaoTable {
  pessoa_id: string;
  permissao: Permissao;
}

export interface Database {
  auditoria: AuditoriaTable;
  pessoa: PessoaTable;
  pessoa_permissao: PessoaPermissaoTable;
  sessao: SessaoTable;
}

export type Auditoria = Selectable<AuditoriaTable>;
export type NovaAuditoria = Insertable<AuditoriaTable>;

export type Pessoa = Selectable<PessoaTable>;
