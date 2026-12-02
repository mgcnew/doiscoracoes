import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    globalSetup: ['test/globalSetup.ts'],
    // Todos os arquivos usam o mesmo banco de teste; em paralelo, um apagaria os dados do outro.
    fileParallelism: false,
  },
});
