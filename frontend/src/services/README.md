# services

Contratos (interfaces TypeScript) que as telas usam para obter e alterar dados.

- `contracts/*.ts` — interfaces por domínio. **Não** há URLs nem `fetch`: o
  backend ainda não existe. Os tipos vêm de `src/domain`, nunca de `src/mocks`.
- `mock/*.ts` — implementação em memória com os dados fictícios do Claude Design
  (`src/mocks`). Toda alteração vive só na memória da aba.
- `index.ts` — escolhe a implementação. Para integrar o backend, crie
  `http/*.ts` implementando as mesmas interfaces e troque aqui.

Dois formatos de contrato:

- **Com estado compartilhado** (`snapshot()` + `subscribe()`): pedidos, caixa,
  entregas, financeiro, estoque, produtos, promoções, clientes, funcionários,
  fornecedores, permissões. Nas telas: `useLive(services.<domínio>)`.
- **Só leitura assíncrona** (`Promise`): auth, painel, relatórios,
  configurações e o histórico de pedidos. Nas telas: `useResource`.
