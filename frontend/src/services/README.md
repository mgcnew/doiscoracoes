# services

Contratos (interfaces TypeScript) que as telas usam para obter e alterar dados.

- `contracts/*.ts` — interfaces por domínio. **Não** há URLs nem `fetch`: o
  backend ainda não existe.
- `mock/*.ts` — implementação em memória com os dados fictícios do Claude Design
  (`src/mocks`). Toda alteração vive só na memória da aba.
- `index.ts` — escolhe a implementação. Para integrar o backend, crie
  `http/*.ts` implementando as mesmas interfaces e troque aqui.
