import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { celark } from './celark.ts';

// `npm run dev:api` (modo "api") liga o acesso à API local; `/api` é repassado ao backend.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), celark],
  define: mode === 'api' ? { 'import.meta.env.VITE_API_URL': JSON.stringify('/api') } : {},
  server: {
    proxy: { '/api': { target: 'http://127.0.0.1:3333', rewrite: (path) => path.replace(/^\/api/, '') } },
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
}));
