# services

Contratos (interfaces TypeScript) que as telas usam para obter e alterar dados.

- `contracts/*.ts` — interfaces por domínio. **Não** há URLs nem `fetch`: o
  backend ainda não existe. Os tipos vêm de `src/domain`, nunca de `src/mocks`.
- `mock/*.ts` — implementação em memória com os dados fictícios do Claude Design
  (`src/mocks`). Toda alteração vive só na memória da aba.
- `http/*.ts` — implementação pela API (`http/client.ts` faz as chamadas e guarda
  o token). Já existe para `auth`, `equipe`, `produtos` e `promocoes`; os outros domínios entram um a um.
- `index.ts` — escolhe a implementação. Com `VITE_API_URL` (`npm run dev:api`),
  `auth` usa a API; sem ela, tudo é simulado.

Dois formatos de contrato:

- **Com estado compartilhado** (`snapshot()` + `subscribe()`): pedidos, caixa,
  entregas, financeiro, estoque, clientes, funcionários, fornecedores. Nas telas: `useLive(services.<domínio>)`.
- **Só leitura assíncrona** (`Promise`): auth, painel, relatórios,
  configurações e o histórico de pedidos. Nas telas: `useResource`.
