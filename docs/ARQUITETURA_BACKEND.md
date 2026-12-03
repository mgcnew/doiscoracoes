# Arquitetura do backend — Dois Corações

Autorizado em 02/12/2026 (DEC-13, Documento Mestre v1.2). Já existem a **fundação** (estrutura, banco, migrações, auditoria e verificação de saúde) o módulo de **pessoas e permissões** (seção 3.1) e o **acesso por PIN** (seção 3.2), com rotas HTTP. O frontend ainda não usa a API.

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

### 3.2 Acesso por PIN (`src/acesso/sessao.ts`, `pin.ts`)

- **PIN de 4 números** gerado pelo sistema ao cadastrar ou redefinir, mostrado uma vez para o proprietário entregar. Recusa todos iguais e sequências (1111, 1234, 4321). Guardado com `scrypt` e sal próprio.
- **Troca obrigatória** no primeiro acesso e depois de uma redefinição: com o PIN provisório, a sessão só serve para `trocar-pin`, `eu` e `sair`; o resto responde `troca_pin_obrigatoria`.
- **Bloqueio:** 5 erros seguidos bloqueiam a pessoa por 15 min (`PIN_TENTATIVAS`, `PIN_BLOQUEIO_MINUTOS`). A contagem é gravada com a linha da pessoa travada, para tentativas simultâneas não escaparem do limite. Redefinir o PIN desbloqueia.
- **Sessão:** token aleatório de 32 bytes no cabeçalho `Authorization: Bearer`. O banco guarda só o hash; o token vale até 12 h (`SESSAO_HORAS`) ou até sair. Desativar a pessoa, redefinir o PIN ou trocá-lo derruba as outras sessões dela. Diferente de um token assinado (JWT), dá para encerrar uma sessão na hora.
- **Trocar de pessoa no aparelho** é só entrar de novo; cada pessoa tem a própria sessão.
- **Respostas iguais** para código errado, pessoa inexistente ou desativada, para não revelar quem existe.
- **Permissões lidas a cada requisição:** mudar as permissões de alguém vale na próxima ação, sem sair.
- A tela de entrada (`GET /acesso/pessoas`) é pública e mostra só nome, apelido, cargo e perfil das pessoas ativas, como no design.

### 3.3 Rotas

| Rota | Quem |
|------|------|
| `GET /saude` | Público |
| `GET /acesso/pessoas`, `POST /acesso/entrar` | Público |
| `GET /acesso/eu`, `POST /acesso/sair`, `POST /acesso/trocar-pin` | Com sessão, mesmo com PIN provisório |
| `GET /pessoas/:id` | A própria pessoa ou acesso total |
| `GET /pessoas`, `POST /pessoas`, `PATCH /pessoas/:id`, `POST /pessoas/:id/desativar`, `/reativar`, `/redefinir-pin` | Acesso total |

Erros: `400 dados_invalidos`, `401 sem_sessao` ou `codigo_errado`, `403 sem_permissao` ou `troca_pin_obrigatoria`, `409 ultima_conta_acesso_total`, `423 bloqueado`.

### 3.4 Catálogo (`src/catalogo/`, etapa 5)

- **Uma lista só** (D-02): categorias, produtos, variações (preço), tamanhos, bordas e adicionais, promoções. Salão, balcão, delivery e cardápio leem a mesma.
- **Pizza × item:** pizza tem um preço por tamanho (tamanhos são do restaurante, para o meio a meio juntar sabores do mesmo tamanho); item tem um preço só.
- **Preço em um lugar só:** `catalogo/preco.ts`, funções puras e testadas. `melhorPreco` aplica só a promoção de menor preço (PRC-002); `precoItem` faz o meio a meio pelo maior preço já com as promoções (C-Q13) e soma bordas e adicionais; `aplicarDescontoManual` vem depois (PRC-001). Detalhes em PRC-003.
- **Data e hora no fuso de São Paulo** para vigência, dia da semana e horário da promoção; horário que passa da meia-noite é aceito.
- **Mudar preço não recria a variação:** pedidos antigos continuam ligados à mesma variação; tamanho que sai fica inativo.
- **Disponível** (C-12) é ligar e desligar no cardápio, sem mexer no estoque; produto desligado não entra em pedido de nenhum canal (C-Q11). Estoque e proteção do cardápio contra zerados ficam para a etapa 10.
- **Permissões:** ler e calcular, qualquer sessão; produtos, preços, bordas e promoções, `pr_preco`; ligar e desligar, `pr_disp`. Tudo com auditoria.
- **Ainda não:** os turnos de venda (almoço, noite) ficam gravados no produto, mas o sistema ainda não esconde o produto fora do turno, porque os horários (seção 6 do Mestre) não estão configurados.

| Rota | Quem |
|------|------|
| `GET /catalogo?canal=salao` | Com sessão |
| `POST /catalogo/preco` (`{ canal, sabores, tamanhoId, complementos }`) | Com sessão |
| `POST /categorias`, `/tamanhos`, `/complementos`, `/produtos`; `PATCH /produtos/:id`; `PUT /produtos/:id/precos` | `pr_preco` |
| `POST /produtos/:id/disponibilidade` | `pr_disp` |
| `GET /promocoes` | Com sessão |
| `POST /promocoes`, `POST /promocoes/:id/estado` | `pr_preco` |

### 3.5 Pedidos e comandas (`src/pedidos/`, etapa 6a)

- **Pedido único** (D-08) com etapas `aguardando → preparo → pronto → entrega → concluido`, ou `recusado`. Os caminhos permitidos estão em `TRANSICOES`; voltar uma etapa existe para o "Desfazer" e fica na linha do tempo como evento próprio (invariante 9).
- **Número** (D-12, C-Q10): contador com trava na tabela `contador`, não `sequence`, para uma transação desfeita não deixar buraco. Tudo é validado e o preço calculado **antes** de tirar o número: envio inválido não consome número (critério 25). Há teste com seis pedidos ao mesmo tempo.
- **Preço:** cada item é calculado pelo catálogo (`calcularItem`), nunca pelo valor que a tela manda; o pedido guarda uma cópia da descrição, das variações e do preço do momento. Desconto manual por item com `ped_desc` e motivo (PRC-001).
- **Comanda** (D-10): uma aberta por mesa (índice único parcial). Acrescentar itens na mesa é um pedido novo na mesma comanda; o mapa do salão vem das comandas abertas. A comanda fecha no pagamento (etapa 7).
- **Delivery:** nome e endereço obrigatórios; a taxa é informada pela equipe e marcada como manual (FIN-040) até o cálculo por rota (etapa 11). O entregador é escolhido ao despachar (C-07); ele mesmo pode concluir a entrega.
- **Permissões:** criar e mover, `ped_criar`; a cozinha (`coz_preparo`) só marca pronto e desfaz (D-05); recusar, `ped_cancel`, só pedido aguardando, com motivo, e o número fica (C-Q10).
- **Parâmetros** na tabela `parametro`: quantidade de mesas (12, exemplo) e motivos de recusa.
- **Cancelar** (6b): item por item ou o pedido inteiro, com `ped_cancel` e motivo (FIN-001, C-Q03). A linha do item não some: `quantidade_cancelada` conta as unidades que saíram. Sem nada ativo, o pedido fica `cancelado` e o número continua com ele. Estorno de pedido pago entra com a etapa 7.
- **Acrescentar** (FIN-037) em balcão, retirada e delivery, em qualquer etapa; depois de pronto ou despachado, o pedido fica marcado como alterado (FIN-038). Na mesa, acrescentar é pedido novo na comanda.
- **Transferir** (D-10), com `ped_cancel`: a comanda inteira para outra mesa (juntando, se a outra estiver ocupada) ou unidades de um item, que saem da origem como cancelamento e entram num pedido novo da outra mesa pelo mesmo preço.
- **Avisos ao vivo** (D-08): `GET /eventos/pedidos` (SSE) manda `event: pedidos` a cada mudança; a tela relê. O emissor é em memória (uma instância por ambiente); com mais de uma, trocar por LISTEN/NOTIFY. O frontend lê com `fetch`, porque o `EventSource` não manda o cabeçalho da sessão, e relê a cada 30 s se a conexão cair.

| Rota | Quem |
|------|------|
| `GET /pedidos/andamento`, `/pedidos/historico`, `/pedidos/motivos-recusa`, `/pedidos/:id`, `/mesas`, `/entregadores` | Com sessão |
| `POST /pedidos` | `ped_criar` (desconto: `ped_desc`) |
| `POST /pedidos/:id/etapa` (`{ para, entregadorId }`) | `ped_criar`; cozinha: `coz_preparo`; entregador: a própria entrega |
| `POST /pedidos/:id/recusar` | `ped_cancel` |
| `POST /pedidos/:id/cancelar`, `/pedidos/:id/itens/:itemId/cancelar`, `/pedidos/:id/itens/:itemId/transferir`, `/mesas/:mesa/transferir` | `ped_cancel` |
| `POST /pedidos/:id/itens` (acrescentar) | `ped_criar` |
| `GET /eventos/pedidos` (SSE) | Com sessão |

### 3.6 Caixa do turno (`src/caixa/`, etapa 7a)

- **Um caixa físico, um turno aberto** (EST-01): índice único parcial em `turno_caixa`.
- **Fundo variável** (FIN-009): quem abre conta o dinheiro. O esperado é o que o último fechamento deixou na gaveta; se não bater, a justificativa é obrigatória, mas a abertura não é bloqueada.
- **Movimentos** em `movimento_caixa`, com o valor positivo quando entra e negativo quando sai: suprimento, sangria (com destino, C-Q07) e despesa (com categoria; acima do limite, R$ 150 de exemplo, só avisa, FIN-010). Sangria e suprimento são movimentos internos (FIN-008, invariante 7). Os tipos `venda` e `devolucao_entregador` já existem para as etapas 7b e 8.
- **Nada é apagado** (invariante 9): "desfazer" lança a reversão vinculada (`reverte_id`, único), com motivo.
- **Lançamento posterior** (FIN-067): `ocorridoEm` entre a abertura e agora, marcado `lancado_depois`.
- **Fechar** (FIN-007): esperado = fundo + movimentos; com diferença, motivo "sei" (com justificativa) ou "não sei". Sangria do excedente opcional no fechamento (C-Q07); o que sobra é o fundo esperado da próxima abertura. Não bloqueia o próximo turno.
- **Permissões:** operar, `cx_proprio`, só no próprio turno (quem tem acesso total, em qualquer um); despesa, `cx_despesa`; ver fechamentos de outros, `cx_outros`; dar ciência de diferença, só acesso total.
- **Ainda não:** a despesa ainda não vira lançamento no Financeiro (etapa 9). Vendas em dinheiro entram pelo Receber pagamento (seção 3.7), como movimento `venda`; devolução em dinheiro ao cliente sai como `devolucao_cliente`.

| Rota | Quem |
|------|------|
| `GET /caixa`, `GET /caixa/fechamentos` | Com sessão (fechamentos: os próprios, ou todos com `cx_outros`) |
| `POST /caixa/abrir`, `/caixa/movimentos`, `/caixa/movimentos/:id/reverter`, `/caixa/fechar` | `cx_proprio` (despesa: `cx_despesa`) |
| `POST /caixa/fechamentos/:id/reconhecer` | Acesso total |

### 3.7 Pagamentos da conta (`src/pagamentos/`, etapa 7b)

- **A conta** é a comanda da mesa ou o pedido de balcão, retirada e delivery (`RefConta`). Ela é calculada, não guardada: produtos líquidos dos pedidos ativos, taxa de entrega, taxa de serviço (C-Q12, percentual guardado na conta ao abrir, conforme o canal, FIN-068) e gorjeta paga. `falta` e `aDevolver` saem do total pago menos o devolvido.
- **Pagamento** (`pagamento`): meio, destino (caixa, conta, maquininha, entregador; seção 5.2), composição por componente em centavos, com soma garantida por restrição no banco (FIN-061). Sem edição, a distribuição é proporcional ao saldo, pelo maior resto (`alocacao.ts`, FIN-064); editada, nenhum componente passa do próprio saldo.
- **Idempotência** (FIN-051): a chave vem do aparelho e é única; reenviar não cria outro pagamento. Pagamento igual na mesma conta em 10 minutos pede `confirmarSemelhante`. A linha da conta é travada (`for update`) durante o registro.
- **Dinheiro no caixa** cria o movimento `venda` no turno aberto, pelo valor pago (o troco fica registrado no pagamento). Pix, cartão e vale não passam pela gaveta; o turno mostra esses valores à parte (`foraDaGaveta` em `GET /caixa`). Com o entregador, o pagamento guarda quem recebeu; a pendência vem na etapa 8.
- **Nada é reescrito:** desfazer lança a reversão vinculada (valores negativos, `reverte_id` único) e, se foi dinheiro, a reversão no caixa.
- **Taxa de serviço removida** (FIN-003, FIN-063): autor, hora e motivo na conta; o que foi pago a mais vira `aDevolver`.
- **Devolução** (FIN-016): pedida com motivo, fica pendente; confirmada, sai do caixa se for em dinheiro. Não passa do valor a devolver.
- **Fechar a mesa:** quitada, sem devolução em aberto e sem pedido na cozinha; mudar de mesa leva os pagamentos junto.
- **Permissões:** PAG-001 do Documento Mestre.

| Rota | Quem |
|------|------|
| `GET /contas/por-pedido/:numero`, `GET /contas/:tipo/:id` | Com sessão |
| `POST /contas/:tipo/:id/pagamentos`, `/remover-servico`, `POST /contas/comanda/:id/fechar` | `ped_criar` ou `cx_proprio` |
| `POST /pagamentos/:id/reverter` | Quem lançou, com a conta aberta; senão `ped_cancel` |
| `POST /contas/:tipo/:id/devolucoes`, `POST /devolucoes/:id/confirmar` | `ped_cancel` (confirmar em dinheiro: `cx_proprio`) |

### 3.8 Entregas e acerto do entregador (`src/entregas/`, etapa 8)

- **Período** (`periodo_entregador`, C-Q16.3): um aberto por entregador, independente do turno do caixa. Abre sozinho no primeiro despacho (`periodoParaDespacho`); com pendência de período anterior, o despacho é recusado e o período precisa ser iniciado com ciência (FIN-057), que fica gravada com o valor.
- **Pendência por evento** (`pendencias.ts`): cada pagamento com destino `entregador` que não foi desfeito, menos os `repasse_item` ligados a ele. Ligada ao pedido e ao período do pedido. Não é guardada como saldo.
- **"Entreguei e recebi"** (`concluirEntrega`): registra o que faltava pelo mesmo `receberPagamento` (dinheiro e Pix com o entregador; cartão na maquininha) e conclui o pedido. O entregador só registra pagamento do próprio pedido na rua.
- **Repasse** (`repasse_entregador` + `repasse_item`): parcial, idempotente pela chave, quita as pendências mais antigas primeiro; dinheiro entra no caixa como `devolucao_entregador`. Acima do devido é recusado (FIN-065). Nunca cria venda nem pagamento.
- **Remuneração** (`remuneracao_lancamento`): devida = taxa calculada das entregas concluídas (C-Q04, `pedido.taxa_calculada_centavos`, antes do desconto na taxa cobrada) + ajustes com motivo; pagamento é lançamento à parte, em dinheiro sai do caixa (`remuneracao_entregador`). Nenhum cálculo compensa com as pendências (FIN-043, FIN-048).
- **Encerrar** não quita: sem entrega na rua; com pendência do período, justificativa obrigatória.
- **Permissões:** ENT-001 do Documento Mestre.

| Rota | Quem |
|------|------|
| `GET /entregas` | `en_dev`, `en_acerto` ou `ped_criar` |
| `GET /entregas/minhas` | O próprio entregador |
| `POST /entregas/pedidos/:id/concluir` | O entregador do pedido, ou `ped_criar` |
| `POST /entregadores/:id/repasses` | `en_dev` |
| `POST /entregadores/:id/periodo`, `POST /periodos/:id/encerrar`, `/remuneracao`, `/ajustes` | `en_acerto` |

### 3.9 Financeiro (`src/financeiro/`, etapa 9a)

- **Contas financeiras** (`conta_financeira`): saldo inicial com data; uma delas marcada como a que recebe o Pix (seção 5.2). O **saldo calculado** vem de `extratoDe`, que junta os lançamentos manuais (`lancamento_conta`: transferência em par ligado, retirada pessoal, ajuste), as contas pagas e o fiado recebido pela conta e, na conta do Pix, o que pagamentos, repasses, remuneração e devoluções já registram. Nada é copiado: cada fato fica onde nasceu. O saldo do extrato é só informado (`saldo_informado`).
- **Contas a pagar** (`conta_pagar` + `conta_pagar_pagamento`): parcelas pelo `dividirParcelas` (C-Q08), pagamento parcial idempotente pela chave, desfazer por reversão ligada, pelo caixa como `despesa` no turno aberto, recorrente cria o mês seguinte ao quitar, aviso de conta igual (FIN-017).
- **Contas a receber** (`conta_receber` + `conta_receber_recebimento`): o fiado nasce de `converterEmFiado` (`src/pagamentos/`), que soma na conta como `fiado` e fecha a mesa; recebimento parcial em dinheiro (caixa, `recebimento_fiado`) ou Pix (conta do Pix).
- **Despesas do mês** (`resumoDespesas`): contas por categoria (fixa ou variável no parâmetro `categorias_financeiro`), pequenas despesas lançadas direto no caixa e remuneração de entregadores.
- **Permissões:** FNC-001 do Documento Mestre.

| Rota | Quem |
|------|------|
| `GET /financeiro/contas-financeiras`, `/contas-pagar`, `/contas-receber`, `/despesas?mes=AAAA-MM` | `fin_ver` |
| `POST /financeiro/contas-pagar`, `/contas-pagar/:id/pagamentos`, `/contas-pagar/:id/cancelar`, `/pagamentos-conta/:id/desfazer`, `/contas-financeiras/:id/saldo-informado` | `fin_ver` (pelo caixa: `cx_despesa`) |
| `POST /financeiro/contas-financeiras`, `/transferencias`, `/retiradas`, `/contas-financeiras/:id/ajustes`, `POST /contas/:tipo/:id/fiado` | Acesso total |
| `POST /financeiro/contas-receber/:id/recebimentos` | `fin_ver`, ou `cx_proprio` em dinheiro |

### 3.10 Maquininha e repasses (`src/financeiro/maquininha.ts`, `repasses.ts`, etapa 9b)

- **Recebíveis** (`recebiveis`): pagamentos com destino `maquininha` e repasses de entregador pela maquininha, ainda sem `conciliacao_item`; desfeitos não entram. O esperado e a data prevista saem do parâmetro `maquininha_taxas` (FIN-066), calculados na hora.
- **Conciliação** (`conciliacao_maquininha` + `conciliacao_item`, único por venda): idempotente pela chave; a taxa da operadora é o bruto menos o creditado, com restrição no banco. No extrato, a conta da maquininha (`recebe_maquininha`) recebe as vendas e perde o bruto conciliado; a conta de destino recebe o creditado.
- **Serviço e gorjeta** (`disponivelParaRepasse`, seção 5.5): soma dos componentes em pagamentos não desfeitos e com o restaurante (com o entregador, só depois do repasse inteiro); serviço de conta com a taxa removida não conta; menos os `repasse_funcionario`. O repasse trava a categoria com `pg_advisory_xact_lock`, e o segundo pedido simultâneo vê o disponível já reduzido (critério 15).
- **Adiantamento** (`adiantamento`, tipo `adiantamento` ou `acerto`): saldo por pessoa; acerto até o saldo.
- **Caixa:** `repasse_funcionario`, `adiantamento` e `retirada_pessoal` são movimentos próprios (com `pessoa_id`).
- **Permissões:** FNC-002 do Documento Mestre.

| Rota | Quem |
|------|------|
| `GET /financeiro/maquininha`, `POST /financeiro/maquininha/conciliacoes`, `GET /financeiro/repasses` | `fin_ver` |
| `PUT /financeiro/maquininha/taxas`, `POST /financeiro/repasses`, `/adiantamentos`, `/adiantamentos/acertos` | Acesso total |

### 3.11 Compras, fornecedores e estoque (`src/compras/`, etapa 10)

- **Quantidades em milésimos** da unidade base (1 kg = 1000), em `item_estoque` (un, kg, l). O **saldo** é a soma de `movimento_estoque` (entrada de compra, contagem com esperado e contado, perda com motivo).
- **Compra** (`compra` + `compra_item`): registrar cria as contas a pagar com as parcelas da nota (`conta_pagar.compra_id`, `fornecedor_id`) e não mexe no estoque (critério 10). A chave da NF-e é única.
- **Conferência** (`receberCompra`): todo item ligado a um item de estoque; entra o recebido na unidade base (`quantidade_compra × fator`); custo médio ponderado em `custo_medio` (centésimos de centavo por unidade, FIN-027); a falta vira `pendencia_fornecedor` pelo custo unitário da nota (C-Q05, critério 27).
- **XML da NF-e:** lido no navegador (`frontend/src/domain/nfe.ts`); o backend recebe a compra já estruturada.
- **Compra paga na hora:** conta a pagar do fornecedor quitada na mesma transação, pelo caixa (despesa) ou por uma conta.
- **Permissões:** COM-001 do Documento Mestre.

| Rota | Quem |
|------|------|
| `GET/POST /fornecedores`, `POST /fornecedores/pendencias/:id/resolver` | Acesso total ou gerente |
| `POST /compras`, `GET /compras/:id`, `POST /compras/:id/recebimento` | Acesso total ou gerente |
| `POST /compras/na-hora` | Acesso total ou gerente; em dinheiro, também `cx_despesa` |
| `GET/POST /estoque`, `PUT /estoque/:id/minimo`, `POST /estoque/:id/contagens`, `/perdas` | Acesso total ou gerente |

### 3.12 Cardápio do cliente, clientes e horários (`src/cardapio/`, `src/clientes/`, etapa 11a)

- **Horários** (`horarios.ts`, parâmetro `horarios`): turnos com início e fim, turnos por dia da semana e datas especiais que prevalecem (C-Q16.1); `situacaoDoHorario` considera o turno de ontem que passa da meia-noite.
- **Rotas públicas** (`/publico/*`, sem sessão): o catálogo do canal com a situação do horário; `criarPedidoDoCardapio` valida horário, itens e dados antes de tirar o número (C-Q10), entra `aguardando` (ou `preparo` com `cardapio_confirmacao_automatica`), grava a forma de pagamento como `pagamento_intencao` (FIN-035) e a chave do aparelho em `chave_publica` (única: reenviar não duplica). O acompanhamento devolve só número, etapa e total.
- **Clientes** (`cliente` + `cliente_endereco`): telefone só com os dígitos; o pedido com telefone se liga ao cliente (`pedido.cliente_id`); restrição completa e CPF só com `cl_restr`.
- **Crédito do fiado:** `converterEmFiado` com `clienteId` confere o limite (fiado em aberto + o que falta) e a restrição de crédito; sem `excecao`, recusa (C-Q06, C-Q15).
- **Permissões:** CAR-001 do Documento Mestre.

| Rota | Quem |
|------|------|
| `GET /publico/cardapio`, `POST /publico/pedidos`, `GET /publico/pedidos/:chave` | Sem login |
| `GET /configuracoes/horarios` | Com sessão |
| `PUT /configuracoes/horarios`, `PUT /configuracoes/cardapio`, `PUT /clientes/:id/credito` | Acesso total |
| `GET/POST /clientes`, `POST /clientes/:id/enderecos` | `ped_criar` ou `cx_proprio` |

### 3.13 Integrações (`src/integracoes/`, etapa 11b)

- **Chaves no ambiente**, nunca no banco nem na tela: `GOOGLE_MAPS_CHAVE`, `WHATSAPP_TOKEN`, `WHATSAPP_NUMERO_ID` (ver `.env.example`). Vazias, a integração fica desligada. Os testes apagam essas variáveis.
- **Taxa pela rota** (`rota.ts`): `taxaPelaDistancia` (EST-02) e `calcularTaxaEntrega`, que devolve `rota`, `fora_da_area` ou `manual` com o motivo; o pedido da equipe e o do cardápio calculam no servidor (INT-001). O cálculo é injetável (`CalculaRota`) para teste.
- **Eventos** (`eventos.ts`): dentro da transação da operação, `registrarComanda` põe a comanda na fila `impressao` (INT-003) e `registrarAviso` põe o aviso em `notificacao` (INT-002, só com `whatsapp_consentimento`). Depois do commit, o ouvinte dos avisos ao vivo chama `enviarAvisosPendentes` (WhatsApp Cloud API, modelos `dc_<evento>`, até 3 tentativas).
- **Impressão:** a VPS não alcança a rede do restaurante, então a tela `/impressao` do frontend, aberta no computador ligado à Celark, busca a fila e imprime pelo navegador (80 mm). `marcarImpressa` garante uma impressão por comanda.

| Rota | Quem |
|------|------|
| `GET /entregas/taxa` | Com sessão |
| `GET /publico/taxa` | Sem login (só a taxa ou "fora da área") |
| `GET /configuracoes/integracoes`, `GET /impressoes/pendentes`, `POST /impressoes/:id/impressa`, `GET /pedidos/:id/avisos` | Com sessão |
| `PUT /configuracoes/entrega`, `PUT /configuracoes/restaurante` | Acesso total |

Dados de exemplo (produtos e preços do design, bordas e promoção inventadas; só com o catálogo vazio):

```bash
docker compose exec api node src/cli/exemplo.ts
```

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

Instalação (uma vez por ambiente): cria a primeira conta com acesso total e mostra o código provisório.

```bash
docker compose exec api node src/cli/instalar.ts --nome Valdeci
```

## 5. Próximos passos

Na ordem de dependência das Pendências (P0):
1. ~~Pessoas, perfis e permissões por pessoa~~ (feito, seção 3.1).
2. ~~Autenticação por PIN, rotas de pessoas e instalação~~ (feito, seções 3.2 e 3.3). A tela de entrada do frontend já usa a API (`npm run dev:api`).
3. ~~Catálogo único de produtos~~ (seção 3.4; telas de Produtos e Promoções ligadas). Pedidos com número sequencial no backend: feito na etapa 6a (seção 3.5).
4. ~~Caixa por turno e pagamentos (seção 5 do Documento Mestre), com idempotência (FIN-051)~~ (feito, seções 3.6 e 3.7).
5. Trocar os serviços simulados do frontend por `services/http/*`, módulo a módulo (ARQUITETURA_FRONTEND 3.3).
