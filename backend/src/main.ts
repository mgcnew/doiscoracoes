import { buildApp } from './app.ts';
import { loadConfig, parametrosAcesso } from './config.ts';
import { createDb } from './db/index.ts';
import { migrateToLatest } from './db/migrate.ts';

const config = loadConfig();
const db = createDb(config.DATABASE_URL);
const app = buildApp({ db, acesso: parametrosAcesso(config), logger: { level: config.LOG_LEVEL }, confiarProxy: config.CONFIAR_PROXY, arquivosDir: config.ARQUIVOS_DIR, tarefas: true });

// Uma única instância por ambiente (EST-04): migrar na partida evita um passo manual no deploy.
const applied = await migrateToLatest(db);
if (applied.length) app.log.info({ applied }, 'migrações aplicadas');

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    app.log.info({ signal }, 'encerrando');
    await app.close();
    await db.destroy();
    process.exit(0);
  });
}

await app.listen({ host: config.HOST, port: config.PORT });
