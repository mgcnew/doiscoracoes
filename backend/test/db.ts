import { loadEnvFile } from 'node:process';

/** URL do banco de teste. Nunca usa DATABASE_URL, para não apagar o banco de desenvolvimento. */
export function testDatabaseUrl(): string {
  try {
    loadEnvFile(new URL('../.env', import.meta.url));
  } catch {
    // Sem .env: a variável pode vir do ambiente (CI).
  }
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('Defina TEST_DATABASE_URL (veja backend/.env.example)');
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL precisa apontar para um banco terminado em _test');
  }
  return url;
}

/** Limites pequenos e explícitos, para os testes de bloqueio não dependerem do padrão. */
export const acessoTeste = { sessaoHoras: 12, tentativas: 3, bloqueioMinutos: 15 };
