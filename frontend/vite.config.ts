import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import cascadeLayers from '@csstools/postcss-cascade-layers';
import type { Plugin } from 'postcss';
import { celark } from './celark.ts';

// Preserva os seletores e breakpoints do Tailwind, inclusive no modo PDV.
const compatibilidade: Plugin = {
  postcssPlugin: 'webview-pdv',
  OnceExit(root) {
    root.walkDecls(d => {
      const eixo = /^(padding|margin|inset|scroll-padding)-(inline|block)$/.exec(d.prop);
      if (eixo) {
        const lados = eixo[2] === 'inline' ? ['left', 'right'] : ['top', 'bottom'];
        for (const lado of lados) d.cloneBefore({ prop: eixo[1] === 'inset' ? lado : eixo[1] + '-' + lado });
      }
      if (/\ddvh/.test(d.value)) d.cloneBefore({ value: d.value.replaceAll('dvh', 'vh') });
    });
  },
};

// `npm run dev:api` (modo "api") liga o acesso à API local; `/api` é repassado ao backend.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), celark],
  // O WebView 80 da Elgin não interpreta atribuições lógicas nem blocos @layer.
  build: { target: 'chrome80', cssTarget: 'chrome80' },
  css: { postcss: { plugins: [cascadeLayers(), compatibilidade] } },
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
