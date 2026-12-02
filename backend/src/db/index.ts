import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { Database } from './schema.ts';

// `bigint` (int8) chega como texto por padrão. Os valores do sistema são centavos e contagens,
// muito abaixo de Number.MAX_SAFE_INTEGER, então são lidos como número (invariante 13).
pg.types.setTypeParser(pg.types.builtins.INT8, (value) => {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) throw new Error(`Inteiro fora do limite seguro: ${value}`);
  return n;
});

// `date` sem fuso: lido como texto "aaaa-mm-dd", para o dia não mudar com o fuso do servidor.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

export type Db = Kysely<Database>;

export function createDb(connectionString: string): Db {
  return new Kysely<Database>({
    dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString, max: 10 }) }),
  });
}
