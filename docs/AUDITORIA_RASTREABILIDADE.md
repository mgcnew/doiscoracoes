# Auditoria de Rastreabilidade — Decisões aprovadas × Repositório

Data: 01/12/2026 · Branch `contratos-servicos`, commit `22a5db9` ("Base para o Documento Mestre"), árvore limpa · Escopo: `docs/`, `frontend/src` (domain, services/contracts, services/mock, mocks, features), `frontend/e2e`

Este relatório **não altera** código, testes, configuração nem outros documentos. Ele **não toma decisões de negócio**: onde a regra falta ou é ambígua, registra a pergunta, as alternativas e uma recomendação técnica.

## Atualização de 02/12/2026

O corpo deste relatório é um retrato do commit `22a5db9` e **não foi reescrito**. O que mudou depois:

- **Perguntas da seção C: todas decididas.** As respostas estão no `docs/DOCUMENTO_MESTRE.md` (v1.0 a v1.2), que prevalece sobre este relatório. A FIN-057 deixou de estar pausada e foi aprovada; a seção C.4 não bloqueia mais nada.
- **Backend autorizado** (DEC-13) e com fundação em `backend/` (`docs/ARQUITETURA_BACKEND.md`). Isso muda a classe destes itens:

| Item | Antes | Agora | Onde |
|------|-------|-------|------|
| Tecnologia (backend) | `NÃO_VERIFICÁVEL` | Node 24, TypeScript, PostgreSQL 17, Docker Compose | `docker-compose.yml`, `backend/` |
| D-T05 Trilha de auditoria | Pendente | Feita: tabela só de inserção, gravada na transação da operação | `backend/src/auditoria.ts`; migração `0001` |
| C-06, C-09, D-05, D-06, EST-06 | `FRONTEND_SUPERADO` | **No backend:** permissões por pessoa, padrão do perfil-base, tela inicial do atendente, cozinha como atendente com `coz_preparo`, gestão da equipe só com acesso total, última conta com acesso total protegida (critério 30). Com rotas HTTP; o frontend continua simulado | `backend/src/acesso/`; migração `0002`; `backend/test/pessoas.test.ts` |
| D-T04 Autorização por pessoa | Pendente | Parcial: catálogo com as 12 permissões da tela de Permissões mais `coz_preparo`. As permissões granulares de cada módulo (estornar, reverter, sangria, ajustar estoque, configurar por seção) entram com o módulo | `backend/src/acesso/permissoes.ts` |
| D-11, D-T03 Autenticação | `NÃO_IMPLEMENTADO` | **No backend:** PIN gerado, hash, troca obrigatória, reset por proprietário, bloqueio por tentativas, sessão com expiração e encerramento | `backend/src/acesso/sessao.ts`; migração `0003`; `backend/test/acesso.test.ts` |

---

## 0. Fontes, versão e limites

### 0.1 Fontes examinadas

| Fonte | Versão / observação |
|-------|---------------------|
| `PACOTE_TRANSFERENCIA_CLAUDE_DOIS_CORACOES.md` (fora do repositório) | 01/12/2026. Estrutura, C-03 a C-12, D-02 a D-13, Entrega, Tecnologia, FIN-001 a FIN-056 aprovadas; FIN-057 **pausada** |
| `docs/BASE_DOCUMENTO_MESTRE.md` | Declara base `03fe273`; o HEAD atual é `22a5db9`, que só acrescenta esse próprio documento. O código examinado é o mesmo do `03fe273` |
| `docs/AUDITORIA_FRONTEND.md`, `PENDENCIAS_IMPLEMENTACAO.md`, `MATRIZ_FUNCIONALIDADES.md`, `ARQUITETURA_FRONTEND.md`, `RELATORIO_CONVERSAO.md` | Lidos por meio da Base, que os consolida; trechos conferidos no código |
| `frontend/src/domain/*.ts` (19 arquivos) e testes | Lidos na íntegra |
| `frontend/src/services/contracts/*.ts` (18) e `services/mock/*.ts` | Lidos na íntegra |
| Telas em `frontend/src/features` | Lidas nos trechos que tocam as regras auditadas |
| `frontend/e2e/*.spec.ts` | Verificados nos trechos que fixam comportamento superado |

Estado verificado: 14 arquivos de teste unitário, **48 testes passando** (`vitest run`, executado nesta auditoria). Testes E2E **não foram executados** (a documentação registra 149). Não existe backend, banco, migration nem pasta de servidor no repositório: tudo é simulado em memória.

### 0.2 Limites desta auditoria

1. **O pacote é uma reconstituição resumida** das decisões, como ele próprio declara (linha 6). Cada decisão FIN está em 1 a 3 frases. Quando a interpretação depende de um detalhe que o resumo não traz, o item foi marcado `NÃO_VERIFICÁVEL` e não foi presumido.
2. Itens do pacote sem texto original disponível: todos. Não há como confirmar se termos como "autorizado", "restrição", "venda interna" ou "criação efetiva" têm, no texto original, o sentido que o resumo sugere.
3. **FIN-057 não foi tratada como regra.** Itens que dependem dela estão marcados como bloqueados (seção C.4).
4. A tecnologia de backend (Node/PostgreSQL/Docker/Hostinger) não pode ser verificada, porque não existe código de backend.

### 0.3 Legenda de classificação

| Classe | Significado neste relatório |
|--------|-----------------------------|
| `CONFIRMADO_COMPATÍVEL` | O repositório já segue a regra (mesmo que simulado) |
| `COMPLEMENTAR` | A regra se combina com outra aprovada; precisa ser lida em conjunto |
| `FRONTEND_SUPERADO` | O frontend faz algo **contrário** à regra aprovada. Não é conflito de negócio: o código antigo deve mudar |
| `NÃO_IMPLEMENTADO` | Acréscimo desta auditoria: a regra não tem correspondente no código e nada a contradiz. **Não é conflito** |
| `CONFLITO_ENTRE_APROVADAS` | Duas decisões aprovadas apontam para resultados diferentes no mesmo caso |
| `LACUNA` | A regra aprovada não cobre um caso necessário à implementação |
| `NÃO_VERIFICÁVEL` | O resumo não basta para afirmar o sentido exato |
| `FORA_ESCOPO_V1` | Excluído da V1 pela própria decisão |

Caminhos abaixo são relativos a `frontend/src`, salvo indicação.

---

## A. Resumo executivo

1. O frontend é um protótipo fiel ao design, sem backend, persistência, autenticação nem auditoria. Nenhuma decisão FIN tem implementação real; várias têm simulação **contrária** à regra aprovada.
2. Das 16 decisões pendentes da Base, **14 foram resolvidas** pelas decisões aprovadas (tabela B.0). Continuam abertas a 13 (autorizar o backend) e parte da 16 (lançamento do pagamento no caixa), esta derivável de FIN-048/053/055.
3. **Não foi encontrado nenhum conflito direto entre decisões aprovadas.** Há uma sobreposição real, FIN-001 × FIN-037 (remoção de item de pedido confirmado), e várias complementaridades que precisam ser lidas juntas.
4. As maiores divergências do código antigo estão justamente nas áreas prioritárias: fundo de troco fixo de R$ 200 (FIN-009), acerto do entregador bloqueado e calculado por taxa fixa de R$ 8 (FIN-043/044/047), Pix tratado como "já pago" (FIN-035/053), cartão lançado como conta a receber (FIN-015), "Desfazer" que apaga movimentos e pagamentos (FIN-045/050) e pagamento parcial de conta que sobrescreve o valor (FIN-017).
5. **Riscos críticos:** (a) dupla contagem de receita: cartão como recebível, repasse de entregador e saldo "informado" que sobrescreve o calculado; (b) uma tela afirma que Pix e cartão "entraram no caixa", sem que nada seja lançado; (c) qualquer PIN de 4 dígitos entra, e as permissões só escondem menus; (d) não há identificador de pagamento nem idempotência; (e) os módulos têm estados separados (pedido × entrega, estoque × produto × cardápio).
6. Para modelar o núcleo financeiro sem adivinhar, há **5 perguntas críticas** (C.1): definição de faturamento e classificação das taxas, Pix pela maquininha e vale-refeição, remoção de item, parâmetros da taxa de entrega com efeito de descontos sobre a remuneração, e falta no recebimento de compra.
7. O pacote basta para guiar a arquitetura, mas não para escrever critérios de aceite definitivos, porque as decisões estão resumidas. Recomenda-se anexar o texto original de FIN-001 a FIN-056 ao Documento Mestre.

---

## B. Matriz de rastreabilidade

### B.0 Decisões pendentes da Base (1 a 16) × decisões aprovadas

| Decisão da Base | Resolvida por | Situação | O código atual |
|-----------------|---------------|----------|----------------|
| 1 — Painel inclui conta vencida? (D-01) | FIN-017 ("vencidas continuam no total a pagar e aparecem destacadas") | Resolvida | `FRONTEND_SUPERADO`: `domain/painel.ts:142-143` (`totalContas` exclui `late`) e o teste `domain/painel.test.ts:43` fixam a regra antiga |
| 2 — Promoção por canal (D-02) | D-02 + C-11 (canais por promoção) | Resolvida (alternativa C) | `FRONTEND_SUPERADO` (D-15: três catálogos) |
| 3 — Barra do atendente (D-03) | D-03 (menu por permissão) | Resolvida | `FRONTEND_SUPERADO`: abas fixas em `domain/access.ts:111-115` |
| 4 — Aba Perfil do entregador (D-04) | D-04 | Resolvida (alternativa A) | `CONFIRMADO_COMPATÍVEL` na navegação |
| 5 — Perfil Cozinha (D-05) | D-05 (perfil-base atendente + permissões) | Resolvida (opção nova) | `FRONTEND_SUPERADO`: `mocks/permissoes.ts:12` lista um perfil "Cozinha" |
| 6 — Quem acessa Configurações (D-06) | D-06 | Resolvida | Parcial: `domain/access.ts:61` |
| 7 — Gerente e Financeiro (D-07) | C-09 (permissão específica) | Resolvida (alternativa C) | `FRONTEND_SUPERADO`: `domain/access.ts:52-53` |
| 8 — Telas iniciais (D-09) | C-06 (tela inicial configurável para atendente e garçom) | Resolvida para atendente e garçom; caixa e entregador seguem o design | `FRONTEND_SUPERADO`: `domain/access.ts:129` |
| 9 — WhatsApp (D-13) | D-13 | Resolvida (link + notificações opcionais; sem chatbot) | `NÃO_IMPLEMENTADO` |
| 10 — Código de acesso (D-11) | D-11 | Resolvida | `NÃO_IMPLEMENTADO` |
| 11 — Taxa de entrega | "Entrega" + FIN-039/040/047 | Resolvida em regra; faltam parâmetros (C-Q04) | `FRONTEND_SUPERADO` (três fontes, C-01) |
| 12 — Playwright | Aprovada | — | `CONFIRMADO_COMPATÍVEL` (`@playwright/test` 1.64.1) |
| 13 — Início do backend | Não autorizada ("sem autorização para implementação") | **Aberta** | — |
| 14 — Lista única de produtos | D-02 (catálogo e preços centralizados) + C-10 (variações) | Resolvida em princípio; a forma de exibir no cardápio é escolha técnica | `FRONTEND_SUPERADO` |
| 15 — Vale sai do caixa? | FIN-011 ("pagos pelo caixa ou outro meio real") | Resolvida (alternativa C) | `FRONTEND_SUPERADO`: `services/mock/funcionarios.ts` não toca o caixa |
| 16 — Pagamento em dinheiro entra no caixa? | FIN-048, FIN-053, FIN-055 (recebedor efetivo e destino por parcela) | Derivável: dinheiro no balcão entra no caixa ao confirmar; dinheiro com o entregador entra pela devolução (alternativa C). Ver D-T20 | `FRONTEND_SUPERADO`: `services/mock/pedidos.ts:61-64` não lança nada |

### B.1 Estrutura, acesso e segurança

| ID | Regra (resumo) | Arquivos e linhas | Implementação | Classe | Divergência |
|----|----------------|-------------------|---------------|--------|-------------|
| Estrutura | Um caixa físico por vez; turnos dia e noite | `services/mock/caixa.ts:6,25`; `mocks/configuracoes.ts:6-9` | Simulado | `CONFIRMADO_COMPATÍVEL` (caixa único) | A abertura grava sempre "Conferido por Rafael" (`services/mock/caixa.ts:12`). A passagem de turno com contagem feita por quem assume (FIN-009) não existe |
| C-06 | Atendente e garçom com perfil-base comum, permissões **individuais** e tela inicial configurável | `domain/access.ts:125-131`; `mocks/permissoes.ts:24-29`; `mocks/staff.ts` | Contrário | `FRONTEND_SUPERADO` | As permissões são por perfil, não por pessoa; a tela inicial é fixa (`/mesas`) |
| C-09 | Gerente para o futuro; Financeiro e Relatórios por permissão específica | `domain/access.ts:52-53`; `mocks/permissoes.ts:25` (`fin_ver=0`) | Contrário | `FRONTEND_SUPERADO` | O menu dá ao gerente acesso parcial fixo; salvar permissões não muda o menu |
| D-03 | Menu inferior do garçom por permissão; Cardápio interno separado do público | `domain/access.ts:90-122`; `features/pedidos/NovoPedidoPage.tsx` | Parcial | `FRONTEND_SUPERADO` | As abas são constantes por perfil |
| D-04 | Entregador: dados, PIN, histórico e acertos pelo avatar | `domain/access.ts:118-121`; `features/entregas/EntregadorPage.tsx` | Parcial | `CONFIRMADO_COMPATÍVEL` (navegação) | Troca de PIN e histórico de acertos não existem (PB) |
| D-05 | Cozinha = perfil-base atendente com permissões próprias; não altera preço, desconto nem pagamento; restrição no backend | `app/router.tsx`; `mocks/permissoes.ts:12` | Contrário | `FRONTEND_SUPERADO` | `/cozinha` abre para qualquer perfil com Pedidos; a tela de Permissões mostra o perfil "Cozinha" |
| D-06 | Configurações completas para Valdeci e Vanessa; só proprietários mexem em permissões, finanças sensíveis e integrações; delegação de seções não sensíveis | `domain/access.ts:60-61`; `services/contracts/configuracoes.ts:3` | Parcial | `CONFIRMADO_COMPATÍVEL` (só proprietários) + `NÃO_IMPLEMENTADO` (delegação por seção) | O contrato `salvar(c)` grava tudo de uma vez, sem autorização por seção |
| D-11 | PIN de 4 dígitos gerado, troca no 1º acesso, reset autorizado, hash e limite de tentativas | `services/mock/auth.ts:15-19`; `services/mock/funcionarios.ts:9`; `services/contracts/auth.ts` | Ausente | `NÃO_IMPLEMENTADO` | Qualquer código de 4 dígitos entra, exceto `0000`. O contrato não tem `trocarPin` nem `resetarPin` |
| Tecnologia | React/TS/Vite/Tailwind; backend Node/PostgreSQL/Docker/VPS; Playwright | `frontend/package.json` (React 19.3, TS 6.0, Vite 8.4, Tailwind 4.3, Playwright 1.64.1) | Frontend sim; backend não | `CONFIRMADO_COMPATÍVEL` (frontend) / `NÃO_VERIFICÁVEL` (backend) | — |

### B.2 Pedidos, cardápio e catálogo

| ID | Regra (resumo) | Arquivos e linhas | Implementação | Classe | Divergência |
|----|----------------|-------------------|---------------|--------|-------------|
| C-05 | Confirmação manual por padrão, automática configurável; fora do horário consulta, mas não conclui | `services/mock/pedidos.ts:36`; `mocks/configuracoes.ts:22`; `features/cardapio/CardapioClientePage.tsx:100,158` | Parcial | `FRONTEND_SUPERADO` | O interruptor não tem efeito (o pedido sempre entra "aguardando"); o bloqueio é por produto, e o título "A pizzaria está aberta" é fixo |
| C-07 | Entregador escolhido manualmente no Quadro ou em Entregas; estado único | `domain/pedidos.ts:86-101` (`entregadorPadrao = 'Diego'`); `services/mock/entregas.ts` × `services/mock/pedidos.ts` | Contrário | `FRONTEND_SUPERADO` | O Quadro envia sempre com Diego; pedido e entrega têm estados separados (A-05). `e2e/entregas.spec.ts:7` fixa "Enviar com Diego" |
| C-10 | Meio a meio pelo sabor mais caro; tamanhos como variações; bordas e adicionais com preço e compatibilidade | `domain/catalogo.ts:4` (G/M como categorias); `mocks/pedidos.ts` (#1049, borda como linha avulsa) | Ausente | `FRONTEND_SUPERADO` (tamanho como produto) + `NÃO_IMPLEMENTADO` | — |
| C-11 / D-02 | Promoção para produto ou variação; percentual ou preço fixo; vigência, dias, horários e canais; catálogo central | `domain/produtos.ts:26-32` (`Promo` sem produto, preço ou canal); `features/produtos/PromocoesPage.tsx:27` (`PRECO_NORMAL = 52.9`) | Contrário | `FRONTEND_SUPERADO` | A promoção é só texto; há três catálogos (`catalogo`, `produtos`, `cardapio`) |
| C-03 | Desconto fixo ou percentual, por autorizado, com motivo e auditoria | `mocks/permissoes.ts:16` (`ped_desc`); `features/pedidos/ReceberPagamentoPage.tsx` | Ausente | `NÃO_IMPLEMENTADO` | A permissão existe; a função, não |
| D-08 | Pedido único, estados centralizados, tempo real Quadro e Cozinha | `services/mock/pedidos.ts:9` (store único); `hooks/useOrders.ts` | Simulado na aba | `CONFIRMADO_COMPATÍVEL` (modelo) | O tempo real entre aparelhos é PB |
| D-10 | Uma comanda aberta por mesa, vários pedidos; transferência autorizada e auditada | `domain/pedidos.ts:22-43` (não existe entidade comanda); `services/mock/pedidos.ts:54-60` | Contrário | `FRONTEND_SUPERADO` | Mesa = um pedido. Acrescentar itens a um pedido concluído o reabre "em preparo" (AUD-04). Ver D-T07 |
| D-12 | Número sequencial global, contínuo, gerado no backend na criação efetiva | `services/mock/pedidos.ts:10` (`nextId = 1053`, no cliente) | Simulado | `CONFIRMADO_COMPATÍVEL` (sequência) / `LACUNA` (momento; C-Q10) | — |
| D-13 | WhatsApp: saudação com link; notificações opcionais com consentimento; sem chatbot | — | Ausente | `NÃO_IMPLEMENTADO`; chatbot `FORA_ESCOPO_V1` | — |
| FIN-001 | Cancelamento de pedido ou item por autorizado, com motivo e auditoria; pago exige estorno | `services/mock/pedidos.ts:20-22` (`refuse` sem autor) | Parcial | `NÃO_IMPLEMENTADO` | Só existe "recusar" antes do preparo. Sobreposição com FIN-037 (C-Q03) |
| FIN-036 | Cliente solicita cancelamento; só autorizado efetiva; etapas avançadas exigem avaliação | `features/cardapio/CardapioClientePage.tsx` (acompanhamento ilustrativo) | Ausente | `NÃO_IMPLEMENTADO` | — |
| FIN-037 | Autorizado altera pedido em qualquer etapa, com recálculo e auditoria; alteração ≠ cancelamento | `services/contracts/pedidos.ts:37` (`update(id, patch)` genérico); `services/mock/pedidos.ts:17-19` | Contrário | `FRONTEND_SUPERADO` | O contrato aceita qualquer `Partial<Order>`, sem autor, motivo nem histórico |
| FIN-038 | Alteração de pedido despachado sincroniza com o entregador e gera pendência operacional | — | Ausente | `NÃO_IMPLEMENTADO` | Depende do estado único (C-07) |
| FIN-034 | Cardápio sem conta; dados mínimos; busca por telefone sem expor dados de terceiro | `domain/cardapio.ts:27`; `features/cardapio/CardapioClientePage.tsx:47-57` | Contrário | `FRONTEND_SUPERADO` (**risco de privacidade**) | O cardápio já abre com nome, telefone e endereços de uma cliente (Luciana) |
| FIN-035 | A forma escolhida no cardápio é intenção, não pagamento; troco perguntado | `features/cardapio/CardapioClientePage.tsx:87` (pagamento como texto); `domain/entregas.ts:29` ("Pix, já pago"); `features/entregas/EntregasPage.tsx:177` | Contrário | `FRONTEND_SUPERADO` | Pix aparece como pago sem nenhuma confirmação. Troco: `CONFIRMADO_COMPATÍVEL` |
| FIN-033 | Vários endereços com rótulo e preferido; o pedido guarda cópia; taxa por distância | `services/mock/clientes.ts:22` (um endereço); `domain/cardapio.ts:17-22` (taxa fixa por endereço) | Parcial | `FRONTEND_SUPERADO` (taxa por endereço) | O pedido guarda o endereço como texto (`services/mock/pedidos.ts`): compatível com "cópia" |
| FIN-032 | Cliente exige só nome; CPF único se informado; alerta de telefone repetido; inativar em vez de excluir | `features/cadastros/ClienteForm.tsx:21` (telefone obrigatório) | Contrário | `FRONTEND_SUPERADO` | Não há CPF, alerta de duplicidade nem inativação |

### B.3 Pagamentos, recebíveis e caixa

| ID | Regra (resumo) | Arquivos e linhas | Implementação | Classe | Divergência |
|----|----------------|-------------------|---------------|--------|-------------|
| FIN-002 | Divisão igual ou por itens; pagamentos mistos e parciais; comanda encerra quitada ou com saldo convertido em recebível | `domain/pagamento.ts:32-48`; `features/pedidos/ReceberPagamentoPage.tsx:63-66` | Parcial | `CONFIRMADO_COMPATÍVEL` (igual, misto, quitação) + `NÃO_IMPLEMENTADO` (por item, conversão) | — |
| FIN-003 | Taxa de serviço opcional e removível; gorjeta separada; sem distribuição automática | — | Ausente | `NÃO_IMPLEMENTADO` / `LACUNA` (base de cálculo; C-Q12) | — |
| FIN-004 / 005 / 006 | Fiado para cliente cadastrado; conversão formal em Contas a Receber; limite de crédito; baixa parcial; alertas; sem juros na V1 | `services/contracts/financeiro.ts:9` (`receber` só leitura); `mocks/financeiro.ts:22-27` | Ausente | `NÃO_IMPLEMENTADO` / `COMPLEMENTAR` entre si / `LACUNA` (limite excedido; C-Q06) | — |
| FIN-015 | Cartão credita na hora a conta **interna**; repasse conciliado sem novo crédito | `mocks/financeiro.ts:23-24` (cartão como conta a receber) | Contrário | `FRONTEND_SUPERADO` (**risco de dupla contagem**) | — |
| FIN-016 | Devolução pelo meio usado, também parcial; estorno pendente até a devolução real | — | Ausente | `NÃO_IMPLEMENTADO` | — |
| FIN-050 | Pagamento errado não é sobrescrito: reversão vinculada mais novo lançamento | `services/mock/financeiro.ts:24-26` (`desmarcarPaga`); `services/mock/caixa.ts:17-19` (`desfazerUltimo` apaga); `features/caixa/CaixaPage.tsx:378`; `features/financeiro/ContasPage.tsx:28`; `FinanceiroPage.tsx:331` | Contrário | `FRONTEND_SUPERADO` | O "Desfazer" apaga o registro em vez de criar uma reversão. Na disponibilidade de produto (`e2e/gestao.spec.ts:9`), "Desfazer" é aceitável, porque não é evento financeiro |
| FIN-051 | ID único e idempotência por pagamento; alerta de pagamentos semelhantes | `domain/pagamento.ts:13-17` (`Payment` sem id); `services/contracts/pedidos.ts:41` | Ausente | `NÃO_IMPLEMENTADO` | — |
| FIN-052 | Pagamento antecipado e sinal vinculados ao pedido | `features/pedidos/ReceberPagamentoPage.tsx:22` (`INITIAL_PAYS` fixo na tela) | Simulado de forma frágil | `NÃO_IMPLEMENTADO` | O pagamento prévio do #1049 está escrito no componente, não nos dados |
| FIN-055 | Pagamento misto no delivery; cada parcela com recebedor e destino; só confirmado reduz o saldo | `domain/entregas.ts:24` (`forma` única por entrega) | Contrário | `FRONTEND_SUPERADO` | — |
| FIN-007 | Fecha com sobra ou falta, justificativa (inclusive "causa desconhecida"), reconhecimento posterior dos proprietários, sem bloquear o próximo turno | `domain/caixa.ts:41-45`; `services/mock/caixa.ts:25` | Simulado | `CONFIRMADO_COMPATÍVEL` + `NÃO_IMPLEMENTADO` (reconhecimento pelos proprietários) | A "ciência" atual é do operador |
| FIN-008 | Sangria e suprimento com permissão, motivo e auditoria; movimento interno | `domain/caixa.ts:3,19-22` (`troco` = suprimento, `sangria` "não é despesa") | Simulado | `CONFIRMADO_COMPATÍVEL` (classificação) + `NÃO_IMPLEMENTADO` (permissão, autor) | — |
| FIN-009 | Fundo de troco variável a cada abertura; dinheiro fica entre turnos; quem assume conta; divergência justificada sem bloquear | `domain/caixa.ts:14` (`FUNDO_FIXO = 200`), `:36` (`movimentoARetirar`); `features/caixa/CaixaPage.tsx:454-499` ("Avise um proprietário") | Contrário | `FRONTEND_SUPERADO` | Falta o que fazer com o excedente no fechamento (C-Q07) |
| FIN-010 | Despesa no caixa gera um único lançamento vinculado; categoria obrigatória; limite de R$ 150 só avisa | `services/mock/fornecedores.ts:15-16` (só no caixa); `mocks/permissoes.ts:17` ("Até R$ 150,00 por saída"); `mocks/configuracoes.ts:17` | Contrário | `FRONTEND_SUPERADO` | A despesa não chega ao financeiro; não há aviso de limite; o rótulo sugere teto |
| FIN-011 | Vale por funcionário pago pelo caixa ou outro meio; saldo; acerto manual | `services/mock/funcionarios.ts:13-15`; `domain/funcionarios.ts:30-33` | Parcial | `CONFIRMADO_COMPATÍVEL` (saldo, desconto limitado) + `FRONTEND_SUPERADO` (não sai do caixa; sem meio nem responsável) | — |
| FIN-012 / 013 / 014 | Retirada pessoal em categoria própria; transferência com saída e entrada vinculadas; saldo inicial e calculado; ajuste autorizado | `services/mock/financeiro.ts:50-52` (`informarSaldo` sobrescreve); `features/painel/PainelPage.tsx:820` | Contrário | `FRONTEND_SUPERADO` (saldo) + `NÃO_IMPLEMENTADO` (retirada, transferência) | O "saldo informado" pode virar a conferência do saldo real (FIN-014 admite divergência): ver D-T13 |

### B.4 Entregas e acerto do entregador

| ID | Regra (resumo) | Arquivos e linhas | Implementação | Classe | Divergência |
|----|----------------|-------------------|---------------|--------|-------------|
| Entrega / FIN-039 / FIN-040 | Taxa por distância rodoviária (base até 3 km mais adicional por km, arredondado para cima); falha permite valor manual com motivo; mudança de endereço recalcula | `domain/entregas.ts:3` (`TAXA_ENTREGA = 8`); `mocks/configuracoes.ts:11-16` (faixas de 2 km); `domain/cardapio.ts:21`; `e2e/pedidos.spec.ts:26` | Contrário | `FRONTEND_SUPERADO` / `LACUNA` (parâmetros; C-Q04) | — |
| FIN-041 / 042 | Entrega frustrada não cancela; retorno confirmado; remuneração decidida pelo autorizado | `domain/entregas.ts:5` (sem estado de frustrada ou retorno) | Ausente | `NÃO_IMPLEMENTADO`; `COMPLEMENTAR` com FIN-047 | — |
| FIN-043 | Acerto por pessoa e período; devolução de dinheiro e pagamento de remuneração são operações distintas; compensação só explícita | `domain/entregas.ts:36,43` (entregas × R$ 8, com `antes`); `services/mock/entregas.ts:32-36` (lança `kind: 'despesa'`) | Parcial | `CONFIRMADO_COMPATÍVEL` (devolução separada da remuneração) + `FRONTEND_SUPERADO` (taxa fixa, acerto diário) | A remuneração entra como "Pagamento de despesa" do caixa (classificação: C-Q01) |
| FIN-044 | Liquidação parcial; pendências individualizadas; conferência pode encerrar com saldo pendente | `domain/entregas.ts:48-53` (`situacaoAcerto` bloqueia); `services/mock/entregas.ts:22-31` (recebe tudo ou nada); `domain/entregas.test.ts:15` | Contrário | `FRONTEND_SUPERADO` | — |
| FIN-045 / 046 | Acerto confirmado imutável; correção por ajuste vinculado; comprovante detalhado; entregador só vê os próprios | `services/contracts/entregas.ts:5` (`acertados` só guarda a forma); `services/mock/entregas.ts:15` (outro entregador vê as entregas de Marcos) | Ausente | `NÃO_IMPLEMENTADO` | O atalho do `riderDoUsuario` precisa sumir com dados reais |
| FIN-047 | Entregador recebe a taxa cobrada nas entregas concluídas; exceções autorizadas; sem efeito retroativo | `domain/entregas.ts:43`; `features/entregas/EntregadorPage.tsx:119` | Contrário | `FRONTEND_SUPERADO` / `LACUNA` (desconto na taxa; C-Q04) | Usa R$ 8 fixo em vez da taxa cobrada de cada pedido |
| FIN-048 | Registrar tudo o que o entregador recebeu (taxa inclusa), sem desconto automático; meio e recebedor efetivo | `domain/entregas.ts:34` (`dinheiroDoCliente` = produtos + taxa) | Parcial | `CONFIRMADO_COMPATÍVEL` (devolve integral) + `NÃO_IMPLEMENTADO` (Pix e cartão com o entregador, troco real) | — |
| FIN-049 | Fundo de troco do entregador como movimento interno | `domain/entregas.ts:56` (só calcula o troco) | Ausente | `NÃO_IMPLEMENTADO` | — |
| FIN-053 / 054 | Pix manual; distingue Pix direto, Pix na maquininha e Pix na conta pessoal do entregador (vira pendência); repasse separado, sem nova venda | `domain/entregas.ts:6,29`; `features/entregas/EntregasPage.tsx:346` ("Pago pela conta do restaurante", que é Pix do restaurante **para** o entregador) | Contrário | `FRONTEND_SUPERADO` / `LACUNA` (Pix na maquininha; C-Q02) | — |
| FIN-056 | Divergência de acerto com esperado, conferido, diferença e classificação obrigatórios | — (o padrão existe no caixa: `domain/caixa.ts:31-45`) | Ausente | `NÃO_IMPLEMENTADO` | A regra do caixa pode ser reaproveitada |
| FIN-057 | **Pausada** | — | — | Não classificada | Ver C.4 |

### B.5 Compras, estoque, fornecedores e contas a pagar

| ID | Regra (resumo) | Arquivos e linhas | Implementação | Classe | Divergência |
|----|----------------|-------------------|---------------|--------|-------------|
| FIN-017 | Vencidas no total e destacadas; pagamento parcial com histórico; recorrentes geram vencimentos; sem duplicidade | `domain/painel.ts:142-143`; `services/mock/financeiro.ts:21-23` (`marcarPaga` grava `valor` = valor pago); `features/financeiro/FinanceiroPage.tsx:330`; `services/mock/financeiro.ts:38` (`repetirMensal` só muda o rótulo); `domain/financeiro.ts:56` | Contrário | `FRONTEND_SUPERADO`; duplicidade `CONFIRMADO_COMPATÍVEL` | **Pagar parte de uma conta marca a conta como paga e apaga o saldo restante** |
| FIN-018 | Compra ligada a estoque e Contas a Pagar; entrada só do recebido conferido; compra, recebimento e pagamento separados | `domain/compras.ts:22-34`; `services/mock/compras.ts:10-14`; `services/mock/fornecedores.ts:13-21` | Parcial | `CONFIRMADO_COMPATÍVEL` (conferência) + `FRONTEND_SUPERADO` (sem entrada no estoque; a compra paga na hora não passa por estoque) / `LACUNA` (falta no recebimento; C-Q05) | As contas nascem com o valor integral das parcelas da nota, mesmo havendo falta |
| AUD-03 | Parcelas | `services/mock/financeiro.ts:31-41` | Contrário | `LACUNA` (C-Q08) | A data mostrada é sempre a do 1º vencimento; a soma arredondada pode diferir do total |
| FIN-019 / 020 / 028 / 029 | Devolução a fornecedor; perdas; correção de compra recebida; cancelamento | — | Ausente | `NÃO_IMPLEMENTADO` | — |
| FIN-021 | Inventário: quem conta é diferente de quem ajusta, com permissão específica | `services/mock/estoque.ts:11-19` (a contagem ajusta direto) | Contrário | `FRONTEND_SUPERADO` | — |
| FIN-022 / C-12 | Mínimo, alertas, sugestão de compra; disponibilidade independente do saldo; opção de indisponibilizar zerados; baixa automática dos controlados | `domain/estoque.ts:22,31`; `services/mock/estoque.ts:20` × `services/mock/produtos.ts` | Parcial | `COMPLEMENTAR` / `NÃO_VERIFICÁVEL` ("venda interna"; C-Q11) | Dois interruptores de disponibilidade separados; a baixa automática não acontece |
| FIN-023 / 024 | Validade de referência manual por produto, sem lotes; alerta; bloqueio opcional | — | Ausente | `COMPLEMENTAR` (a 024 especifica a 023); `NÃO_IMPLEMENTADO` | — |
| FIN-025 | Saldo único por produto, sem localizações | `domain/estoque.ts:12-26` | Simulado | `CONFIRMADO_COMPATÍVEL` | — |
| FIN-026 / 027 | Conversão de embalagem na conferência; custo médio só do recebido; margem só dos controlados | `domain/compras.ts:6` (`unidade` como texto) | Ausente | `NÃO_IMPLEMENTADO` | — |
| FIN-030 / 031 | Fornecedor: só nome obrigatório, CPF/CNPJ único; condição padrão; histórico de preço | `domain/fornecedores.ts:11-20`; `features/compras/FornecedoresPage.tsx` | Parcial (cadastro PB) | `NÃO_IMPLEMENTADO` | O histórico é por compra, não por produto e preço |

---

## C. Conflitos e lacunas que exigem decisão do proprietário

Só entram aqui pontos que **as decisões aprovadas não resolvem** e sem os quais a implementação teria de adivinhar. Nenhuma alternativa foi escolhida. A recomendação técnica é só uma recomendação.

### C.1 Críticas: bloqueiam o modelo financeiro

#### C-Q01 — O que conta como faturamento, recebimento e resultado, e como classificar as taxas
- **Regras envolvidas:** FIN-003 (taxa de serviço, gorjeta), FIN-011 (vale), FIN-043/047 (remuneração = taxa cobrada), FIN-012 (retirada já tem categoria), FIN-015, invariantes 2, 3, 5, 6 e 7.
- **Evidência:** o painel e os relatórios usam números fixos e o "resultado gerencial = faturamento − despesas" (`domain/painel.ts`). O acerto do entregador sai como "Pagamento de despesa" (`services/mock/entregas.ts:35`). Nenhuma decisão diz se a taxa de entrega é receita do restaurante ou valor repassado.
- **Impacto:** sem essa definição, o painel e os relatórios podem contar duas vezes (taxa como receita e remuneração como despesa, ou o inverso) e misturar gorjeta, que é dinheiro de terceiros, com receita.
- **Alternativas:** (A) taxa de entrega como receita e remuneração como despesa operacional; (B) taxa como valor de passagem (nem receita nem despesa), mostrada à parte; (C) taxa como receita, com uma linha "repasses a entregadores" fora das despesas operacionais. Para o faturamento: por data de conclusão do pedido, de confirmação do pedido ou de confirmação do pagamento.
- **Recomendação técnica:** gravar cada componente em separado (produtos, taxa de entrega, taxa de serviço, gorjeta, descontos), para que a classificação seja só de relatório e possa mudar sem migrar dados. Faturamento por pedido concluído e não cancelado, na data de conclusão; recebimento por pagamento confirmado, na data de confirmação. Tratar gorjeta e vale como valores fora do resultado.

#### C-Q02 — Pix pela maquininha do restaurante e vale-refeição
- **Regras envolvidas:** FIN-015 (cartão: crédito imediato na conta interna e conciliação do repasse), FIN-053 (distingue Pix direto, Pix na maquininha e Pix na conta pessoal do entregador, mas só detalha o terceiro).
- **Evidência:** o frontend tem a forma "Vale-refeição" (`domain/pagamento.ts:3,10`) e um recebível "Repasse do vale-refeição" (`mocks/financeiro.ts:25`). Nenhuma decisão trata do vale-refeição.
- **Impacto:** define em qual conta interna o valor entra e se há conciliação posterior. Errar aqui gera a dupla contagem já vista no cartão.
- **Alternativas:** (A) Pix na maquininha = cartão (crédito imediato na conta interna da maquininha e conciliação do repasse); (B) Pix na maquininha credita direto a conta bancária. Vale-refeição: (A) igual ao cartão; (B) recebível até o repasse da operadora; (C) não aceito na V1.
- **Recomendação técnica:** A para os dois, porque reaproveita o fluxo do FIN-015 e mantém uma regra só para "meio intermediado".

#### C-Q03 — Remover ou reduzir item de pedido confirmado: FIN-001 ou FIN-037?
- **Regras envolvidas:** FIN-001 (cancelamento de **itens** só por autorizado, **motivo obrigatório**, estorno se pago); FIN-037 (alteração em qualquer etapa **sem avaliação prévia da etapa**, com histórico e auditoria; "alteração é diferente de cancelamento"); FIN-036 (etapas avançadas exigem avaliação, no cancelamento).
- **Classe:** `CONFLITO_ENTRE_APROVADAS` parcial (sobreposição). Tirar um item de um pedido em preparo cabe nas duas regras, com exigências diferentes (motivo obrigatório e avaliação da etapa num caso, nenhum dos dois no outro).
- **Impacto:** define se a tela pede motivo, se há avaliação de etapa (item já preparado gera perda?) e como fica o estorno parcial.
- **Alternativas:** (A) remoção ou redução de item = cancelamento de item (FIN-001), e a alteração (FIN-037) cobre só acréscimo, troca e dados de entrega; (B) tudo é alteração (FIN-037), com motivo opcional; (C) alteração (FIN-037), mas com motivo obrigatório quando o valor do pedido diminui.
- **Recomendação técnica:** A ou C. As duas mantêm motivo obrigatório sempre que sai valor do pedido, o que protege contra desvio no caixa.

#### C-Q04 — Parâmetros da taxa de entrega e efeito de descontos sobre a remuneração
- **Regras envolvidas:** "Entrega" (valor-base até 3 km mais adicional por km, arredondado para cima), FIN-040, FIN-047 ("recebe integralmente a taxa **cobrada**"), C-03 (desconto), C-11 (promoção).
- **Evidência:** as Configurações têm faixas de 2 km e limite implícito de 8 km (`mocks/configuracoes.ts:11-16`), já superados pela regra aprovada. Faltam os valores e a área.
- **Dados a fornecer (não são decisões de regra):** valor-base, valor por km excedente, endereço de origem e distância máxima (ou área atendida).
- **Decisão necessária:** quando a taxa é reduzida ou zerada por desconto, promoção ou cortesia, o entregador recebe a taxa efetivamente cobrada (menor) ou a taxa calculada pela rota? O texto "taxa cobrada" sugere a primeira, mas o resumo não permite confirmar (`NÃO_VERIFICÁVEL`).
- **Alternativas:** (A) remuneração = taxa efetivamente cobrada; (B) remuneração = taxa calculada, e a diferença é custo do restaurante; (C) decisão caso a caso pelo autorizado (como na FIN-042).
- **Recomendação técnica:** gravar sempre a taxa calculada, a cobrada e a remuneração como três campos. Qualquer das alternativas fica implementável e auditável.

#### C-Q05 — Falta no recebimento de compra (entregue menos que o faturado)
- **Regras envolvidas:** FIN-018 (entrada só do recebido conferido; separar compra, recebimento e pagamento), FIN-019 (devolução), FIN-028 (correção vinculada), FIN-029 (cancelamento parcial).
- **Evidência:** `domain/compras.ts:28-29` calcula a falta e o valor dela, mas `services/mock/compras.ts:11-13` cria as contas a pagar com o valor integral da nota.
- **Impacto:** risco de pagar mercadoria não recebida, ou de abater sem acordo com o fornecedor.
- **Alternativas:** (A) Contas a Pagar mantém o valor da nota e a falta vira pendência com o fornecedor (crédito ou abatimento, conforme FIN-019); (B) as parcelas são abatidas automaticamente pelo valor da falta; (C) o operador escolhe na conferência.
- **Recomendação técnica:** A, com alerta visível na conta a pagar. É a única opção que não altera uma obrigação documentada sem o fornecedor confirmar.

### C.2 Altas

| ID | Pergunta | Regras | Evidência e impacto | Alternativas | Recomendação técnica |
|----|----------|--------|---------------------|--------------|----------------------|
| C-Q06 | O que acontece quando um novo fiado passa do limite de crédito do cliente? | FIN-005 (limite e autorização), FIN-006 (autorização especial só "em situação de restrição") | O resumo não diz se exceder o limite bloqueia. Define a tela de conversão em recebível | (A) bloqueia; (B) permite com autorização especial, como na restrição; (C) só avisa | B, pela coerência com FIN-006 |
| C-Q07 | No fechamento com fundo variável, o operador retira o excedente (sangria final) ou todo o dinheiro fica na gaveta para o próximo turno? | FIN-009, FIN-008, Estrutura | O código calcula "movimento a retirar = tudo acima de R$ 200" (`domain/caixa.ts:36`), já superado. Sem regra, o fechamento não tem o que propor | (A) tudo fica; quem assume conta; (B) sangria obrigatória até um valor configurável; (C) a critério do operador, registrada como sangria | C, com o valor que fica registrado no fechamento e conferido na abertura seguinte |
| C-Q08 | Parcelas: como distribuir os centavos e definir as datas? Meses curtos e dias não úteis? | FIN-017, FIN-018, AUD-03 | Erro de soma e de datas no mock (`services/mock/financeiro.ts:31-41`) | Centavos na 1ª ou na última parcela; mesmo dia do mês ou a cada 30 dias; com ou sem adiar para dia útil | Última parcela ajusta os centavos; mesmo dia do mês (último dia em meses curtos); sem ajuste de dia útil na V1; datas sempre editáveis (nas compras com NF-e, valem as do fornecedor) |
| C-Q09 | A V1 emite documento fiscal (NFC-e) ou só comprovante não fiscal? | AUD-09; Base 10.2 | Afeta o fechamento do pedido, o cancelamento (FIN-001/036) e o cadastro (CPF na nota) | (A) só comprovante não fiscal; (B) NFC-e integrada; (C) emissor externo, sem integração | Decidir antes de modelar cancelamento e estorno; se for B, entra um módulo e um prazo próprios |
| C-Q10 | Em que momento o pedido do cardápio recebe o número global: no envio pelo cliente ou na confirmação pela equipe? | D-12 ("na criação efetiva"), C-05 (confirmação manual) | Hoje o cliente vê o número na hora (`CardapioClientePage.tsx`). Se o número só vier na confirmação, o cliente precisa de outro código de acompanhamento | (A) no envio (pedidos recusados consomem número); (B) na confirmação | A, com um token de acompanhamento separado do número. Mais simples, e a sequência continua contínua |

### C.3 Médias e baixas

| ID | Pergunta | Regras | Por que é preciso |
|----|----------|--------|-------------------|
| C-Q11 | "Venda interna sem saldo" quer dizer venda no salão e balcão, ou consumo de funcionário? A indisponibilização automática de zerados vale para todos os canais ou só para o cardápio público? A FIN-022 manteve a opção da C-12? | C-12, FIN-022, FIN-024 | `NÃO_VERIFICÁVEL` no resumo; define a regra de bloqueio por canal |
| C-Q12 | A taxa de serviço incide sobre o total já com desconto e promoção? Só nas mesas? | FIN-003, C-03, C-11 | Define o cálculo de Receber pagamento |
| C-Q13 | Desconto manual acumula com promoção? No meio a meio com um sabor em promoção, vale o preço promocional? | C-03, C-10, C-11 | Define a ordem dos cálculos de preço |
| C-Q14 | Consumo de funcionário (hoje: "Pizza M calabresa para levar", `mocks/funcionarios.ts:6`) é venda? A que preço? Baixa o estoque? | FIN-011 (só vales), C-12 | O frontend registra consumo como dívida do funcionário, sem regra aprovada |
| C-Q15 | A "situação de restrição" da FIN-006 é o campo "restrição de atendimento" do cliente (`domain/clientes.ts:10-13`) ou um estado financeiro (inadimplência)? | FIN-006, FIN-032 | `NÃO_VERIFICÁVEL` |
| C-Q16 | Estes temas entram na V1? Feriados e exceções de horário; encomendas com data futura (o mock tem "Encomenda de 40 pizzas, metade paga", `mocks/financeiro.ts:26`, ligada à FIN-052); escala e folga de entregadores; retenção e exportação de dados (LGPD); fidelidade | Base 10.2, AUD-09 | Separar o obrigatório da expansão futura. Pode ser respondido em bloco |

### C.4 Bloqueado pela FIN-057 (pausada)

Não são perguntas novas: dependem da proposta pendente. Até a decisão, a implementação deve guardar pendências **por evento, ligadas a entregador, pedido e turno**, sem regra de acúmulo nem de alerta.
- Pendências do entregador entre turnos e dias (dinheiro devolvido num turno diferente daquele em que foi recebido).
- Liquidação ligada a pendências específicas versus saldo global do entregador.
- Alertas por antiguidade ou valor acumulado e se bloqueiam novos despachos (a proposta fala em "sem bloqueio", mas isso não está aprovado).
- A pergunta do pacote "como distinguir o dinheiro… ao cruzar turnos fechados" (seção 8) depende dessa decisão.

### C.5 Complementaridades confirmadas (não exigem decisão)

| Regras | Como ler juntas |
|--------|-----------------|
| FIN-023 + FIN-024 | A 024 é a solução da 023 (validade de referência, sem lote) |
| FIN-047 + FIN-042 + FIN-039 + FIN-045 | Regra geral = taxa cobrada; exceções autorizadas na entrega frustrada; recálculo quando o endereço muda; correção por ajuste vinculado |
| FIN-043 + FIN-048 + FIN-053 + FIN-054 | Nada é compensado automaticamente: devolução, remuneração e repasse são operações separadas |
| FIN-044 + FIN-056 | Encerrar a conferência operacional ≠ quitar |
| FIN-050 + FIN-051 + FIN-016 | Duplicidade verdadeira → reversão administrativa; devolução real → FIN-016 |
| FIN-002 + FIN-004 + FIN-005 | Converter em recebível exige cliente cadastrado; na mesa, cadastra-se na conversão |
| FIN-015 + FIN-014 | Saldo interno calculado e conciliação manual; o saldo "real" informado serve de conferência, não sobrescreve |
| FIN-010 + FIN-008 + FIN-012 | Despesa, movimento interno e retirada pessoal são três classificações diferentes, mesmo saindo da mesma gaveta |
| D-05 + C-06 + D-06 | Perfis-base mais permissões **por pessoa**, alteradas só pelos proprietários |

---

## D. Pendências técnicas de implementação

Podem ser resolvidas sem nova decisão de negócio. A ordem segue a prioridade do pacote.

### D.1 Fundação (P0)
- **D-T01 — Livro financeiro único e imutável.** Cada evento real (pagamento, sangria, suprimento, despesa, devolução ao cliente, repasse, transferência, retirada, ajuste) é uma linha, com tipo, conta ou caixa de destino, autor, data e hora e vínculo de origem. Correção só por evento de reversão vinculado (FIN-028/045/050, invariantes 1 e 9). Valores em centavos inteiros.
- **D-T02 — Pagamento como entidade.** `id`, chave de idempotência, pedido, parcela, meio, recebedor efetivo (caixa, entregador, conta), destino, estado (`intencao`, `pendente_confirmacao`, `confirmado`, `revertido`), quem confirmou (FIN-035/051/053/055). A `Payment` atual (`domain/pagamento.ts:13-17`) não tem nenhum desses campos.
- **D-T03 — Autenticação real (D-11).** PIN gerado, hash, troca obrigatória no 1º acesso, reset autorizado, limite de tentativas, sessão assinada com expiração. Novos métodos no `AuthService`.
- **D-T04 — Autorização no backend, por pessoa.** Catálogo de permissões granulares (desconto, cancelar, estornar, reverter, ajustar estoque, ajustar saldo, sangria, despesa, acerto, ver financeiro, configurar por seção), atribuídas a perfil-base com ajuste individual (C-06, D-05, D-06, C-09). O menu passa a ser calculado das permissões. Testes de acesso negado em todas as rotas e operações sensíveis (AUD-05).
- **D-T05 — Trilha de auditoria** com antes e depois, motivo, autor e autorizador, em toda operação marcada "auditoria" nas decisões.
- **D-T06 — Transações** nas operações que cruzam módulos (Base 8.2), incluindo pagamento → caixa, compra → estoque e contas, e acerto → caixa.

### D.2 Modelo de domínio
- **D-T07 — Separar comanda, pedido e item (D-10).** Item acrescentado depois de servido vira **novo pedido na mesma comanda**, e o pedido concluído não reabre (resolve a AUD-04 sem regra nova). Transferência de itens ou pedidos entre comandas como evento auditado.
- **D-T08 — Estado único de pedido e entrega (C-07, D-08).** Remover `entregadorPadrao`; o despacho exige escolha manual, no Quadro ou em Entregas; incluir estados de entrega frustrada e retorno (FIN-041).
- **D-T09 — Catálogo central (D-02, D-15, C-10).** Produto, variação (tamanho) com preço, borda e adicional com preço e compatibilidade, meio a meio pelo sabor mais caro, atributos de exibição por canal, uma única disponibilidade comercial.
- **D-T10 — Promoções (C-11):** alvo (produto ou variação), tipo (percentual ou preço fixo), vigência, dias, horários e canais. O pedido grava o preço aplicado e a promoção usada.
- **D-T11 — Endereço do cliente (FIN-033):** vários endereços, rótulo, preferido; o pedido guarda cópia do endereço e a distância calculada; a taxa deixa de ficar no endereço.
- **D-T12 — Taxa de entrega (Entrega, FIN-039/040):** serviço de rota com fallback manual identificado; campos de taxa calculada, cobrada e remuneração (ver C-Q04); parâmetros em Configurações.
- **D-T13 — Contas financeiras (FIN-013/014/015):** saldo inicial mais movimentos; "informar saldo" vira "registrar conferência de saldo real", com diferença exibida e ajuste só com permissão. Cartão credita a conta interna no pagamento; a conciliação do repasse só confirma, sem novo crédito; tirar o cartão de "contas a receber".
- **D-T14 — Contas a pagar (FIN-017):** pagamento parcial como evento com saldo remanescente (hoje `marcarPaga` sobrescreve o `valor`); recorrência que gera vencimentos futuros; o total do painel inclui as vencidas, destacadas.
- **D-T15 — Compras (FIN-018/026/027/028/029):** pedido de compra → recebimento conferido (com fator de embalagem) → entrada no estoque com custo médio → contas a pagar. A compra paga na hora também passa pelo recebimento. Categoria vinda do formulário (hoje fixa em "Alimentos", `services/mock/fornecedores.ts:18`).
- **D-T16 — Estoque (FIN-020/021/022/024):** permissões separadas para contar e para ajustar; perdas com motivo; validade de referência; sugestão de compra sem pedido automático; baixa automática dos controlados ao vender.
- **D-T17 — Acerto do entregador (FIN-043 a 049, 053 a 056):** pendências por evento; liquidação parcial; fechamento da conferência com saldo pendente justificado; fundo de troco individual; comprovante; o entregador vê só os próprios dados. Sem regra de acúmulo entre dias até a FIN-057.
- **D-T18 — Caixa (FIN-007/008/009/010):** fundo informado na abertura; contagem e justificativa por quem assume; reconhecimento posterior pelos proprietários; despesa do caixa gera o lançamento financeiro único; aviso (sem bloqueio) acima do limite configurado; operador real da sessão.
- **D-T19 — Vales (FIN-011):** meio de pagamento real (caixa ou conta) com movimento no livro; responsável.
- **D-T20 — Pagamento de pedido no caixa (decisão 16 derivada):** dinheiro confirmado no balcão lança no caixa aberto; dinheiro recebido pelo entregador gera pendência e entra no caixa na devolução; Pix e cartão vão para as contas internas. Nunca dois lançamentos do mesmo dinheiro. Confirmar a leitura no Documento Mestre.

### D.3 Correções imediatas do protótipo (quando a implementação for autorizada)
- **D-T21 — Mensagem falsa:** "…entraram no caixa do turno de Rafael" (`features/pedidos/ReceberPagamentoPage.tsx:85`) afirma um lançamento que não acontece e inclui Pix e cartão no caixa físico.
- **D-T22 — Privacidade no cardápio:** remover o preenchimento com dados da Luciana (`domain/cardapio.ts:27`, `CardapioClientePage.tsx:47-57`); a identificação pelo telefone precisa de confirmação segura (FIN-034).
- **D-T23 — "Desfazer" financeiro:** trocar por reversão vinculada no caixa e nas contas (`services/mock/caixa.ts:17-19`, `services/mock/financeiro.ts:24-26`). Pode continuar em ações não financeiras (disponibilidade de produto).
- **D-T24 — Rótulos superados:** "Pix, já pago" (`domain/entregas.ts:29`); "Até R$ 150,00 por saída" (`mocks/permissoes.ts:17`); "Avise um proprietário" (`CaixaPage.tsx:495`); faixas de 2 km; "fundo fixo"; telefone obrigatório no cadastro de cliente (`ClienteForm.tsx:21`).
- **D-T25 — Pagamento prévio fixo** no componente (`ReceberPagamentoPage.tsx:22`) deve vir do pedido (FIN-052).
- **D-T26 — Interruptor "confirmar pedidos do cardápio"** deve valer (C-05), assim como o estado "restaurante fechado" do cardápio inteiro.

### D.4 Testes que fixam regra superada (atualizar junto com o código)
| Teste | Regra antiga | Regra aprovada |
|-------|--------------|----------------|
| `domain/painel.test.ts:43` | Total sem vencidas | FIN-017 |
| `domain/entregas.test.ts:12,15` | Taxas = entregas × R$ 8; acerto bloqueado | FIN-044, FIN-047 |
| `domain/caixa.test.ts:6` (esperado de R$ 378,40, que inclui a abertura de R$ 200 de `mocks/caixa.ts:5`) | Depende do fundo fixo do mock, não fixa a regra; revisar quando o fundo for variável | FIN-009 |
| `e2e/entregas.spec.ts:7` | "Enviar com Diego" | C-07 |
| `e2e/pedidos.spec.ts:26` | Taxa de R$ 8,00 | Entrega |
| `e2e/compras-financeiro.spec.ts:4-14` | Parcelas da nota viram contas pelo valor integral, sem entrada no estoque | FIN-018 (e C-Q05) |
| `e2e/compras-financeiro.spec.ts:21` | Compra paga em dinheiro só sai do caixa | FIN-010 (lançamento financeiro único vinculado) |

### D.5 Critérios de aceite mínimos para as regras financeiras sensíveis
1. **Idempotência:** reenviar o mesmo pagamento (mesma chave) não cria um segundo registro; dois pagamentos legítimos iguais exigem confirmação explícita e ficam com IDs distintos (FIN-051).
2. **Pix no entregador:** a confirmação quita a parcela do pedido, cria uma pendência do entregador e **não** altera caixa nem conta; o repasse pela maquininha reduz a pendência e **não** cria venda, receita nem pagamento do pedido (FIN-053).
3. **Repasse parcial:** de R$ 50 de pendência, um repasse de R$ 30 deixa R$ 20 pendentes, ligados ao pedido e ao entregador (FIN-054).
4. **Remuneração:** nenhum cálculo desconta a remuneração do dinheiro devolvido sem uma operação explícita de compensação (FIN-043/048).
5. **Cartão:** a venda credita a conta interna uma vez; a conciliação do repasse muda o estado para "conciliado" sem novo crédito (FIN-015).
6. **Reversão:** corrigir um pagamento gera uma reversão mais um novo lançamento; o saldo final é igual ao de um lançamento correto feito desde o início; nada é apagado (FIN-050).
7. **Estorno:** a devolução fica "pendente" até a confirmação da saída real; uma segunda devolução do mesmo valor é recusada (FIN-016).
8. **Caixa:** fechar com diferença sem justificativa é recusado; com "causa desconhecida", é aceito; o próximo turno abre normalmente (FIN-007/009).
9. **Fiado:** converter em recebível encerra a comanda sem criar pagamento; o recebível não aparece em "recebido" (FIN-005, invariante 5).
10. **Compra:** registrar a compra não muda o estoque; só o recebimento conferido muda, pela quantidade recebida (FIN-018, invariante 8).
11. **Movimentos internos:** sangria, suprimento, fundo do entregador e transferência não aparecem em receita nem em despesa (FIN-008/013/049).
12. **Autorização:** para cada operação sensível, um teste de API com usuário sem permissão recebe recusa e não grava nada (D-06, invariante 10).
13. **Conta a pagar parcial:** pagar R$ 100 de uma conta de R$ 300 deixa R$ 200 em aberto e a conta não sai da lista de pendentes (FIN-017).

### D.6 Proposta de estrutura do Documento Mestre (para quando for autorizado)
1. Cabeçalho com versão, data, responsável e changelog.
2. Glossário obrigatório: pedido, comanda, pagamento, movimento de dinheiro, saldo de conta, recebível, repasse, estorno, reversão administrativa, pendência, acerto.
3. Registro de decisões com ID permanente (Estrutura, C-xx, D-xx, FIN-xxx), **texto original integral**, data, quem aprovou, estado (aprovada, pausada, superada por) e decisões relacionadas.
4. Invariantes (seção 7 do pacote).
5. Regras por módulo, cada uma citando os IDs de origem.
6. Matriz de rastreabilidade (esta seção B, mantida atualizada) com arquivos e testes.
7. Perguntas abertas (seção C), com prazo e responsável.
8. Regras antigas do protótipo marcadas como superadas, sem apagar, com o ID que as superou.

---

### Escopo de busca das afirmações de ausência
Para cada item `NÃO_IMPLEMENTADO`, a ausência foi verificada em `frontend/src/domain`, `frontend/src/services` (contratos e simulações) e nas telas do módulo correspondente em `frontend/src/features`. Não há outro código-fonte no repositório.
