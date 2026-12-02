import { Migrator } from 'kysely/migration';
import { loadConfig } from '../config.ts';
import { createDb, type Db } from './index.ts';
import { migrations } from './migrations/index.ts';

/** Aplica as migrações pendentes. Lança erro se alguma falhar; as já aplicadas ficam. */
export async function migrateToLatest(db: Db): Promise<string[]> {
  const migrator = new Migrator({ db, provider: { getMigrations: async () => migrations } });
  const { error, results = [] } = await migrator.migrateToLatest();
  const failed = results.find((r) => r.status === 'Error');
  if (error || failed) {
    throw new Error(`Migração falhou${failed ? `: ${failed.migrationName}` : ''}`, { cause: error });
  }
  return results.map((r) => r.migrationName);
}

if (import.meta.main) {
  const db = createDb(loadConfig().DATABASE_URL);
  try {
    const applied = await migrateToLatest(db);
    console.log(applied.length ? `Aplicadas: ${applied.join(', ')}` : 'Nenhuma migração pendente.');
  } finally {
    await db.destroy();
  }
}
