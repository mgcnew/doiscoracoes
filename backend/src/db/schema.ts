import type { ColumnType, Generated, Insertable, Selectable } from 'kysely';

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

export interface Database {
  auditoria: AuditoriaTable;
}

export type Auditoria = Selectable<AuditoriaTable>;
export type NovaAuditoria = Insertable<AuditoriaTable>;
