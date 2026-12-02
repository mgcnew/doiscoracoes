import { parseArgs } from 'node:util';
import { criarPrimeiroProprietario } from '../acesso/pessoas.ts';
import { loadConfig } from '../config.ts';
import { createDb } from '../db/index.ts';
import { migrateToLatest } from '../db/migrate.ts';

/**
 * Instalação: cria a primeira conta com acesso total e mostra o PIN provisório uma vez.
 * Uso: npm run instalar -- --nome Valdeci [--cargo Proprietário] [--celular ...]
 * No Docker: docker compose exec api node src/cli/instalar.ts --nome Valdeci
 */
const { values } = parseArgs({
  options: { nome: { type: 'string' }, cargo: { type: 'string' }, celular: { type: 'string' } },
});
if (!values.nome) {
  console.error('Informe o nome: --nome Valdeci');
  process.exit(1);
}

const db = createDb(loadConfig().DATABASE_URL);
try {
  await migrateToLatest(db);
  const { pessoa, pinInicial } = await criarPrimeiroProprietario(db, {
    nome: values.nome,
    ...(values.cargo && { cargo: values.cargo }),
    ...(values.celular && { celular: values.celular }),
  });
  console.log(`Conta criada: ${pessoa.nome} (${pessoa.cargo}), acesso total.`);
  console.log(`Código provisório: ${pinInicial}`);
  console.log('Ele precisa ser trocado no primeiro acesso. Cadastre o resto da equipe pela tela de Funcionários.');
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
