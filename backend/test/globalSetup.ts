import { sql } from 'kysely';
import { createDb } from '../src/db/index.ts';
import { migrateToLatest } from '../src/db/migrate.ts';
import { testDatabaseUrl } from './db.ts';

/** Recria o esquema do banco de teste do zero e aplica todas as migrações, uma vez por execução. */
export default async function setup(): Promise<void> {
  const db = createDb(testDatabaseUrl());
  try {
    await sql`drop schema public cascade`.execute(db);
    await sql`create schema public`.execute(db);
    await migrateToLatest(db);
  } finally {
    await db.destroy();
  }
}
