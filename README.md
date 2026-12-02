# Dois Corações — Sistema de gestão

Restaurante e Pizzaria Dois Corações.

- `frontend/` — aplicação web React + TypeScript + Vite + Tailwind (convertida do Claude Design).
- `docs/` — auditoria, matriz de funcionalidades, arquitetura, pendências e relatório de conversão.
- `backend/` — API Node.js + TypeScript + PostgreSQL (fundação: banco, migrações, auditoria, saúde). Ver [`docs/ARQUITETURA_BACKEND.md`](docs/ARQUITETURA_BACKEND.md).

O frontend ainda usa dados simulados; os módulos serão ligados à API um a um.

```bash
cp .env.example .env      # troque a senha
docker compose up -d --build
curl localhost:3333/saude
```

```bash
cd frontend
npm install
npm run dev
```

Acesso de demonstração: em `/entrar`, toque em uma pessoa e digite qualquer código de 4 números (exceto `0000`, que mostra o erro). **Não há segurança real.** O cardápio do cliente fica em `/cardapio`.

Verificação completa: `npm run check` (typecheck, lint, testes e build). Testes de ponta a ponta: `npm run test:e2e` (Playwright; na primeira vez, `npx playwright install chromium`).

Documentação: [`docs/`](docs/) — auditoria, matriz de funcionalidades, arquitetura, pendências e relatório da conversão.
