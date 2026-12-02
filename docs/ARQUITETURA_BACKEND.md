# Arquitetura do backend — Dois Corações

Autorizado em 02/12/2026 (DEC-13, Documento Mestre v1.2). Já existem a **fundação** (estrutura, banco, migrações, auditoria e verificação de saúde) e o módulo de **pessoas e permissões** (seção 3.1). As rotas HTTP desse módulo chegam junto com a autenticação.

## 1. Stack

| Peça | Escolha | Motivo |
|------|---------|--------|
| Runtime | Node 24, TypeScript executado direto (`node src/main.ts`) | Sem etapa de build; o `tsc` só confere os tipos. Mesma regra `erasableSyntaxOnly` do frontend |
| HTTP | Fastify 5 | Rápido, com log estruturado (pino) e `inject` para testar sem abrir porta |
| Banco | PostgreSQL 17 | EST-03 |
| Acesso ao banco | Kysely (query builder tipado) + `pg` | SQL explícito e transações visíveis, que as operações que cruzam módulos exigem (ARQUITETURA_FRONTEND 3.4.1) |
| Validação | Zod 4 | Configuração hoje; entradas da API depois |
| Testes | Vitest contra um Postgres real (`doiscoracoes_test`) | As regras dependem de transação e de gatilhos do banco; simular o banco esconderia erros |

## 2. Estrutura

```
docker-compose.yml        db (Postgres) + api, ambiente local (EST-04)
.env.example              senha do banco e portas; copie para .env
infra/postgres/init/      roda na criação do volume (cria o banco de teste)
backend/
  src/main.ts             partida: config → banco → migrações → porta
  src/app.ts              buildApp(): rotas, request id, formato de erro
  src/config.ts           variáveis de ambiente validadas
  src/auditoria.ts        registrarAuditoria(trx, …)
  src/db/                 conexão, tipos das tabelas, migrações
  src/routes/             uma função por grupo de rotas
  test/                   testes contra o banco de teste
```

## 3. Decisões

- **Dinheiro em centavos inteiros** (invariante 13). Colunas `bigint`; o driver lê `bigint` como número e falha se passar do limite seguro.
- **Auditoria só aceita inserção.** Um gatilho no banco recusa `UPDATE`, `DELETE` e `TRUNCATE` na tabela `auditoria` (invariante 9). `registrarAuditoria` recebe a transação da operação: as duas entram juntas ou nenhuma entra.
- **Migrações listadas à mão** em `src/db/migrations/index.ts`, numeradas. Aplicadas na partida da API (uma instância por ambiente) ou com `npm run migrate`.
- **Cada resposta tem `x-request-id`**, também presente no log. Erros seguem `{ "erro": { "codigo", "mensagem" } }`; erros internos não expõem detalhes.
- **Rede:** o Postgres só escuta em `127.0.0.1`. A API escuta na rede local (porta 3333) para testar nos aparelhos do restaurante pelo Wi-Fi.
- **Banco de teste separado.** Os testes só rodam se `TEST_DATABASE_URL` terminar em `_test`, e recriam o esquema a cada execução.

### 3.1 Pessoas e permissões (`src/acesso/`)

- **Perfil-base é ponto de partida, não regra fixa** (C-06). Ao cadastrar, a pessoa recebe o padrão do perfil (`PADRAO_DO_PERFIL`, copiado da tela de Permissões) e depois cada permissão é dela, na tabela `pessoa_permissao`. Trocar o perfil recomeça pelo padrão do novo perfil.
- **Acesso total = perfil `proprietario`** (EST-06). O cargo exibido é outro campo: Vanessa tem perfil `proprietario` e cargo "Gerente". Quem tem acesso total pode tudo e não precisa de linhas em `pessoa_permissao`.
- **Exclusivas do acesso total** (D-06): cadastrar a equipe e alterar permissões (`gerir_equipe`), parâmetros financeiros sensíveis (`cfg_sensivel`) e integrações (`integracoes`). Não se concedem a ninguém.
- **Cozinha** é uma pessoa com perfil atendente e a permissão `coz_preparo` (D-05). Não existe perfil "cozinha".
- **Fixas:** o operador de caixa sempre tem `cx_proprio`. A tela inicial (Mesas ou Pedidos) só existe para atendentes; o banco garante isso.
- **Última conta com acesso total** (EST-06, critério 30): rebaixar ou desativar é recusado se não sobrar outra ativa. Uma trava da transação (`pg_advisory_xact_lock`) impede que duas mudanças simultâneas deixem o sistema sem ninguém; há teste para isso.
- **Ninguém é apagado:** pessoa sai por desativação, com motivo, e pode ser reativada. Toda mudança gera auditoria com antes e depois.
- **Instalação:** `criarPrimeiroProprietario` só funciona com o banco sem nenhuma conta com acesso total.

## 4. Como rodar

```bash
cp .env.example .env              # troque a senha
docker compose up -d --build      # banco + API em http://localhost:3333/saude
```

Desenvolvimento da API fora do Docker, com o banco do Compose:

```bash
cd backend
cp .env.example .env              # mesma senha do .env da raiz
npm install
npm run dev                       # recarrega ao salvar
npm run check                     # tipos, lint e testes
```

## 5. Próximos passos

Na ordem de dependência das Pendências (P0):
1. ~~Pessoas, perfis e permissões por pessoa~~ (feito, seção 3.1).
2. Autenticação por PIN com hash, limite de tentativas e sessão assinada (D-11), com as rotas de pessoas e permissões e o comando de instalação do primeiro proprietário.
3. Catálogo único de produtos (D-02, C-10) e depois pedidos com número sequencial no backend (D-12, C-Q10).
4. Caixa por turno e pagamentos (seção 5 do Documento Mestre), com idempotência (FIN-051).
5. Trocar os serviços simulados do frontend por `services/http/*`, módulo a módulo (ARQUITETURA_FRONTEND 3.3).
