import type { Kysely } from 'kysely';
import type { Database, NovaAuditoria } from './db/schema.ts';

/**
 * Grava um registro de auditoria. Recebe a transação da operação auditada,
 * para que a operação e o registro entrem juntos ou não entrem.
 */
export async function registrarAuditoria(trx: Kysely<Database>, entrada: NovaAuditoria): Promise<number> {
  const { id } = await trx
    .insertInto('auditoria')
    .values({
      ...entrada,
      antes: entrada.antes === undefined ? null : JSON.stringify(entrada.antes),
      depois: entrada.depois === undefined ? null : JSON.stringify(entrada.depois),
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}
