# Base para o Documento Mestre — Dois Corações

Data: 01/12/2026 · Base: branch `contratos-servicos`, commit `03fe273` · Escopo: frontend em `frontend/` e documentos em `docs/`

Este documento reúne o que o design desenhou e o que o frontend implementa, para confrontar com as regras reais do restaurante. **Ele não toma decisões de negócio.** Quando uma regra está indefinida ou contraditória, registra as alternativas e o impacto técnico de cada uma.

Fontes consolidadas:

| Documento | Conteúdo usado aqui |
|-----------|---------------------|
| `docs/AUDITORIA_FRONTEND.md` (revisão 3) | Inventário de telas, achados A-01 a A-13, divergências D-01 a D-15 |
| `docs/PENDENCIAS_IMPLEMENTACAO.md` | Decisões 1 a 16, pendências P0, P1 e P2, riscos |
| `docs/MATRIZ_FUNCIONALIDADES.md` | Estado de cada elemento (FF, SIM, PB, INC, NI) |
| `docs/ARQUITETURA_FRONTEND.md` | Contratos de serviço, operações que cruzam módulos (3.4.1), testes (5.1) |
| `docs/RELATORIO_CONVERSAO.md` | Origem (33 artboards do Claude Design), mudanças em relação ao design |
| Código em `frontend/src` | Regras puras em `domain/`, dados do design em `mocks/`, contratos em `services/` |

Legenda dos estados (da Matriz):

| Sigla | Significado |
|-------|-------------|
| **FF** | Funciona no frontend sem dado externo (cálculo, filtro, validação, navegação) |
| **SIM** | Funciona na tela, mas com dado fictício e só na memória da aba |
| **PB** | Depende de backend ou integração; a tela avisa que não está disponível |
| **INC** | Comportamento parcial |
| **NI** | Só visual, sem comportamento |

> **Atenção geral.** Nenhum dado é real. Tudo o que "salva" se perde ao recarregar. Não há autenticação, autorização, backend nem integração. Os valores, nomes e datas são os do design (sábado 28/11/2026, 20h40).

---

## Sumário

1. [Inventário dos módulos e funcionalidades](#1-inventário-dos-módulos-e-funcionalidades)
2. [Perfis e acesso](#2-perfis-e-acesso)
3. [Divergências do design (D-01 a D-15)](#3-divergências-do-design-d-01-a-d-15)
4. [Decisões pendentes (1 a 16)](#4-decisões-pendentes-1-a-16)
5. [Achados desta consolidação (C-01 a C-12)](#5-achados-desta-consolidação-c-01-a-c-12)
6. [Regras de negócio identificadas](#6-regras-de-negócio-identificadas)
7. [Fluxos operacionais existentes](#7-fluxos-operacionais-existentes)
8. [Dependências entre módulos](#8-dependências-entre-módulos)
9. [Funcionalidades simuladas e pendentes de backend](#9-funcionalidades-simuladas-e-pendentes-de-backend)
10. [Lacunas entre o design e a produção](#10-lacunas-entre-o-design-e-a-produção)
11. [Mapa de referências](#11-mapa-de-referências)

---

## 1. Inventário dos módulos e funcionalidades

A lista de módulos segue a numeração do Documento Mestre usada na Matriz (módulos 1 a 15).

| # | Módulo | Telas e rotas | O que existe | Situação | Arquivos principais |
|---|--------|---------------|--------------|----------|---------------------|
| 1 | Painel dos proprietários | `/inicio` | Faturamento por período (hoje, ontem, semana, mês), ticket médio, turnos, gráfico, recebimentos por forma, canais, situação agora, pedidos em andamento, alertas, contas a pagar da semana, projeção com saldo informado, resultado gerencial | SIM (cálculos FF) | `features/painel/PainelPage.tsx`, `domain/painel.ts`, `mocks/painel.ts`, `services/contracts/painel.ts` |
| 2 | Pedidos de salão, balcão e delivery | `/pedidos`, `/pedidos/novo`, `/pedidos/historico`, `/pedidos/:id/pagamento`, `/mesas`, `/mesas/:n` | Quadro por etapa, filtros, busca, avançar etapa com "Desfazer", recusar com motivo; novo pedido com comanda; histórico do dia; receber pagamento dividido com troco; mapa de mesas e itens por mesa | SIM (regras FF) | `features/pedidos/*`, `features/mesas/MesasPage.tsx`, `domain/pedidos.ts`, `domain/pagamento.ts`, `services/contracts/pedidos.ts` |
| 3 | Cardápio digital do cliente | `/cardapio` (pública) | Categorias, promoção em destaque, indisponível e fora de horário, carrinho, entrega ou retirada, endereço, pagamento, troco, validação de telefone, confirmação | SIM (fluxo FF) | `features/cardapio/CardapioClientePage.tsx`, `domain/cardapio.ts`, `services/contracts/cardapio.ts` |
| 4 | Produtos, categorias e promoções | `/produtos`, `/promocoes` | Disponibilidade com "Desfazer", edição de nome, preço, horários e baixa automática; campanhas ativas, pausadas e encerradas; nova promoção com prévia, rascunho ou agendamento | SIM; criação de produto PB | `features/produtos/*`, `domain/produtos.ts`, `services/contracts/produtos.ts`, `promocoes.ts` |
| 5 | Produção (cozinha) | `/cozinha` (tela cheia) | Pedidos em preparo, atraso destacado a partir de 12 min, "Pronto" com "Desfazer" | SIM | `features/cozinha/CozinhaPage.tsx`, `domain/pedidos.ts` (`COZINHA_ATRASO_MIN`) |
| 6 | Caixa por turno | `/caixa` | Abrir com conferência do fundo fixo; troco, sangria e despesa; conferência com diferença, motivo, justificativa e ciência; fechamento; histórico; próximo turno | SIM (regras FF) | `features/caixa/CaixaPage.tsx`, `domain/caixa.ts`, `services/contracts/caixa.ts` |
| 7 | Financeiro | `/financeiro`, `/financeiro/contas` | Contas a pagar com filtros e situação; marcar como paga; linha digitável; nova conta com parcelas e aviso de duplicidade; registrar despesa; contas a receber; despesas do mês; saldos informados; contas a pagar no celular | SIM; comprovante e movimentos PB | `features/financeiro/*`, `features/cadastros/FinanceiroForms.tsx`, `domain/financeiro.ts`, `services/contracts/financeiro.ts` |
| 8 | Compras, fornecedores e estoque | `/compras`, `/compras/nota-fiscal`, `/estoque`, `/estoque/:id` | Fornecedores e histórico; compra paga na hora; conferência de NF-e com itens novos e faltas; parcelas viram contas; estoque com mínimo, filtros, movimentações; contagem com ajuste | SIM; XML e baixa automática PB | `features/compras/*`, `features/estoque/EstoquePage.tsx`, `domain/compras.ts`, `domain/estoque.ts`, `services/contracts/compras.ts`, `fornecedores.ts`, `estoque.ts` |
| 9 | Entregadores e entregas | `/entregas`, `/entregador`, `/entregador/acerto` | Despacho com escolha de motoboy, devolução do dinheiro, acerto de taxas pelo caixa ou Pix; tela do entregador com entregas e acerto | SIM (regras FF) | `features/entregas/*`, `domain/entregas.ts`, `services/contracts/entregas.ts` |
| 10 | Funcionários e consumo interno | `/funcionarios` | Vales, consumos, descontos, saldo pendente, acerto com desconto limitado ao saldo, cadastro | SIM | `features/funcionarios/FuncionariosPage.tsx`, `features/cadastros/FuncionarioForm.tsx`, `domain/funcionarios.ts` |
| 11 | Clientes | `/clientes` | Busca por nome ou telefone, ficha, contatos e endereços com taxa, preferências, restrição de atendimento por perfil, histórico, cadastro | SIM; edição PB | `features/clientes/ClientesPage.tsx`, `features/cadastros/ClienteForm.tsx`, `domain/clientes.ts` |
| 12 | Usuários e permissões | `/entrar`, `/permissoes` | Escolha da pessoa e código de 4 números; permissões por perfil com interruptores | SIM; **segurança PB** | `features/acesso/LoginPage.tsx`, `features/permissoes/PermissoesPage.tsx`, `domain/access.ts`, `domain/permissoes.ts`, `app/session.tsx`, `app/guards.tsx` |
| 13 | Relatórios | `/relatorios` | Semana passada e mês, faturamento, recebido, despesas, resultado gerencial, vendas por dia ou semana, formas de pagamento, mais vendidos; CSV e PDF | SIM; CSV e PDF FF | `features/relatorios/RelatoriosPage.tsx`, `domain/relatorios.ts` |
| 14 | Configurações | `/configuracoes`, `/design-system` | Dados do restaurante, horários por dia e turno, taxas por distância, fundo fixo e limite de despesa, categorias, impressoras, link do cardápio, confirmação de pedidos do cardápio | SIM; impressão e QR PB | `features/configuracoes/ConfiguracoesPage.tsx`, `domain/configuracoes.ts` |
| 15 | WhatsApp | — | Nada | NI (sem tela no design, D-13) | — |

Telas de apoio criadas na conversão: página "não encontrada" (`app/NotFound.tsx`) e "sem acesso ao módulo" (`app/guards.tsx`). O design system está em `/design-system`.

Origem: 33 artboards do Claude Design (29 telas e 4 de referência: Arquitetura, Direção visual, Componentes, Formulários). Cada artboard por dispositivo virou uma rota responsiva (RELATORIO_CONVERSAO, seção 3).

---

## 2. Perfis e acesso

Matriz atual em `domain/access.ts` (2 = completo, 1 = parcial, 0 = sem acesso). **Só organiza o menu; não é segurança** (AUDITORIA A-01 e A-02).

| Módulo | Proprietário | Gerente | Operador de caixa | Atendente e garçom | Entregador |
|--------|:-:|:-:|:-:|:-:|:-:|
| Início (painel) | 2 | 2 | 1 | 1 | 1 |
| Pedidos | 2 | 2 | 2 | 2 | 1 |
| Entregas | 2 | 2 | 1 | 0 | 1 |
| Clientes | 2 | 2 | 1 | 1 | 0 |
| Caixa do turno | 2 | 2 | 1 | 0 | 0 |
| Financeiro | 2 | 1 | 0 | 0 | 0 |
| Relatórios | 2 | 1 | 0 | 0 | 0 |
| Compras e fornecedores | 2 | 1 | 0 | 0 | 0 |
| Estoque | 2 | 2 | 0 | 0 | 0 |
| Produtos e cardápio | 2 | 2 | 1 | 1 | 0 |
| Promoções | 2 | 1 | 0 | 0 | 0 |
| Funcionários | 2 | 1 | 0 | 0 | 0 |
| Usuários e permissões | 2 | 0 | 0 | 0 | 0 |
| Configurações | 2 | 0 | 0 | 0 | 0 (assumido, D-06) |

Tela inicial por perfil (`HOME_BY_PROFILE`): proprietário e gerente → Início; caixa → Caixa do turno; atendente → Mesas; entregador → Minhas entregas (D-09).

Permissões ajustáveis por perfil na tela de Permissões (`mocks/permissoes.ts`, `PERM_GROUPS`): criar e editar pedidos; cancelar ou recusar ("fica registrado quem cancelou"); dar desconto em pedido; abrir, movimentar e fechar o próprio turno (sempre ligado para operador de caixa); pagar pequenas despesas ("até R$ 150,00 por saída"); ver fechamentos de outros turnos; receber dinheiro dos motoboys; fazer acerto com motoboys; ver restrições completas de clientes; ligar e desligar produtos; alterar preços; ver financeiro e relatórios. **Salvar essas permissões não muda o menu**, que segue a matriz acima.

Equipe fictícia (`mocks/staff.ts`): Valdeci e Vanessa (proprietários), Rafael e Juliana (caixa), Camila (atendente), Paulo (garçom, perfil atendente), Marcos e Diego (entregadores). **Não há nenhuma pessoa com perfil gerente** nos dados do design.

---

## 3. Divergências do design (D-01 a D-15)

O frontend não decidiu nenhuma delas: quando duas telas discordam, seguiu a mais específica e registrou. Cada uma precisa de resposta no Documento Mestre.

### D-01 — Total de contas a pagar do painel exclui a vencida
- **O que o design mostra:** o painel soma "Contas a pagar até 02/12" = R$ 9.878,55, sem a conta vencida de R$ 640,00 (gás), embora ela apareça na lista. O Financeiro inclui a vencida nos pendentes.
- **O que o código faz:** cada tela como no seu artboard. `domain/painel.ts`, função `totalContas`, soma só os grupos não vencidos (com teste em `painel.test.ts`).
- **Ligação:** decisão 1; achado A-08.

### D-02 — Preço promocional só no cardápio do cliente
- **O que o design mostra:** Pizza G calabresa custa R$ 64,90 no Novo pedido, em Produtos e na tela do garçom, e R$ 54,90 no cardápio do cliente (promoção "Pizza G calabresa por R$ 54,90", de 23/11 a 29/11, "só no horário da noite").
- **O que o código faz:** a promoção vale só no cardápio do cliente (`mocks/cardapio.ts`, campo `old`). O catálogo do salão (`mocks/catalogo.ts`) e Produtos (`mocks/produtos.ts`) mantêm R$ 64,90.
- **Ligação:** decisão 2; D-15.

### D-03 — Barra inferior do atendente
- **O que o design mostra:** a Arquitetura lista "Pedidos, Novo, Mesas, Cardápio, Mais"; a tela do Garçom usa "Mesas, Pedidos, Novo, Mais".
- **O que o código faz:** segue a tela do Garçom. "Cardápio" fica no "Mais" (`domain/access.ts`, `BOTTOM_TABS.atendente`).
- **Ligação:** decisão 3.

### D-04 — Entregador sem aba "Perfil"
- **O que o design mostra:** a Arquitetura lista "Minhas entregas, Acerto, Perfil"; a tela do entregador tem 2 abas.
- **O que o código faz:** 2 abas; o perfil abre pelo avatar (`BOTTOM_TABS.entregador`).
- **Ligação:** decisão 4.

### D-05 — Perfil "Cozinha" sem lugar na matriz
- **O que o design mostra:** a tela de Permissões lista Aparecida Souza com perfil "Cozinha" e acesso "Tela da cozinha". A matriz da Arquitetura não tem esse perfil.
- **O que o código faz:** não existe perfil Cozinha. A tela `/cozinha` usa o perfil de quem estiver logado (qualquer um com acesso a Pedidos).
- **Ligação:** decisão 5.

### D-06 — Configurações fora da matriz de acesso
- **O que o design mostra:** a tela existe, mas a matriz não diz quem a vê.
- **O que o código faz:** assume só proprietários (`domain/access.ts`, comentário em `configuracoes`).
- **Ligação:** decisão 6.

### D-07 — Gerente e o Financeiro
- **O que o design mostra:** a matriz dá ao gerente acesso "parcial" a Financeiro e Relatórios; na tela de Permissões, "Ver financeiro e relatórios" está desligado para gerente.
- **O que o código faz:** o menu segue a matriz (gerente vê Financeiro); a tela de Permissões mostra o padrão do design.
- **Ligação:** decisão 7.

### D-08 — Pedido #1053 na cozinha
- **O que o design mostra:** a Cozinha mostra o pedido #1053 (Mesa 5) em preparo; o Quadro não tem esse pedido.
- **O que o código faz:** segue o Quadro. O #1053 aparece ao criar um pedido novo (numeração sequencial a partir de 1053).
- **Ligação:** coerência de dados; resolve-se com uma fonte única de pedidos.

### D-09 — Painel por perfil só desenhado para proprietários
- **O que o design mostra:** a Arquitetura diz que o painel "muda por perfil", mas só o painel dos proprietários foi desenhado.
- **O que o código faz:** caixa vai para Caixa do turno; atendente para Mesas; entregador para Minhas entregas.
- **Ligação:** decisão 8.

### D-10 — Mesas com total e sem pedido
- **O que o design mostra:** no mapa do garçom, as mesas 5 (R$ 76,90) e 9 (conta pedida, R$ 212,30) têm total, mas nenhum pedido no Quadro. A mesa 2 aponta para o pedido #1037, que está no histórico como "mesa aberta".
- **O que o código faz:** tocar nas mesas 5 e 9 avisa que o design não detalha os itens.
- **Ligação:** D-14; fonte única de pedidos.

### D-11 — Código de acesso do funcionário
- **O que o design mostra:** o cadastro de funcionário diz que "o sistema cria um código de 4 números".
- **O que o código faz:** não cria código, para não simular segurança.
- **Ligação:** decisão 10.

### D-12 — Número fixo no cardápio do cliente
- **O que o design mostra:** o cardápio sempre confirma o "Pedido #1051".
- **O que o código faz:** gera o próximo número do quadro simulado.
- **Ligação:** numeração de pedidos (seção 6.2).

### D-13 — WhatsApp sem telas
- **O que o design mostra:** o módulo 15 da lista não tem nenhuma tela. Só aparece "Celular, WhatsApp" como rótulo de telefone em Clientes.
- **O que o código faz:** nada.
- **Ligação:** decisão 9.

### D-14 — Duas listas de mesas ocupadas
- **O que o design mostra:** o Novo pedido marca as mesas 2, 3 e 7 como ocupadas; o mapa do garçom mostra 2, 3, 5 e 7 ocupadas e 9 com conta pedida.
- **O que o código faz:** cada tela segue o seu artboard. `pedidos.contextoNovoPedido()` devolve `[2, 3, 7]` (`mocks/catalogo.ts`, `MESAS_OCUPADAS`) e `pedidos.mesas()` devolve o mapa (`mocks/pedidos.ts`, `MESAS`). Teste em `services/mock/contratos.test.ts`.
- **Ligação:** a ocupação deveria vir dos pedidos abertos (ARQUITETURA 3.4.1).

### D-15 — Três listas de produtos
- **O que o design mostra:** o catálogo do salão (Novo pedido, Mesas), a tela Produtos e o Cardápio do cliente têm itens e preços diferentes. Exemplos: Pizza M marguerita (R$ 52,90) só existe no catálogo do salão e na tela de Promoções; Pizza G marguerita (R$ 66,90) só no catálogo do salão; Pizza G calabresa a R$ 54,90 só no cardápio (D-02); "Pizza M atum" indisponível nas três, mas por motivos escritos de formas diferentes.
- **O que o código faz:** três contratos separados (`catalogo`, `produtos`, `cardapio`), cada um com os dados do seu artboard.
- **Ligação:** decisão 14.

---

## 4. Decisões pendentes (1 a 16)

Para cada decisão: o que está em aberto, as alternativas encontradas e a consequência técnica de cada uma. **Nenhuma alternativa foi escolhida.** A decisão 12 já foi aprovada e a 13 é uma autorização, não uma regra de negócio; as duas estão aqui para a lista ficar completa.

### Decisão 1 — O total "Contas a pagar até…" do painel inclui a vencida? (D-01)
| Alternativa | Consequência técnica |
|-------------|----------------------|
| A. Não inclui (como no design) | Mantém `totalContas`. O painel precisa mostrar a vencida à parte para ela não sumir da atenção. |
| B. Inclui | Mudar `totalContas` e o teste. O total do painel passa a bater com os "pendentes" do Financeiro. |
| C. Mostra os dois números (a vencer e vencidas) | Muda a interface do bloco; a API devolve os dois totais. |

Situação atual: A. Referências: `domain/painel.ts`, `features/painel/PainelPage.tsx`.

### Decisão 2 — A promoção vale também para salão e balcão? (D-02)
| Alternativa | Consequência técnica |
|-------------|----------------------|
| A. Só no cardápio digital | O preço depende do canal; o pedido grava canal e preço aplicado. |
| B. Em todos os canais | A promoção vira regra central de preço; Novo pedido e Mesas passam a consultar as promoções vigentes. |
| C. Por promoção (cada campanha diz onde vale) | Campo "canais" na promoção; a tela Promoções precisa desse campo, que não existe no design. |

Situação atual: A. Referências: `mocks/cardapio.ts`, `mocks/produtos.ts` (`PROMOS`), `features/produtos/PromocoesPage.tsx`.

### Decisão 3 — Barra inferior do atendente: com ou sem "Cardápio"? (D-03)
| Alternativa | Consequência técnica |
|-------------|----------------------|
| A. Sem (Mesas, Pedidos, Novo, Mais) | Como está. |
| B. Com (Pedidos, Novo, Mesas, Cardápio, Mais) | Só configuração em `BOTTOM_TABS`; sem impacto no backend. |

Situação atual: A. Referência: `domain/access.ts`.

### Decisão 4 — O entregador tem aba "Perfil"? (D-04)
| Alternativa | Consequência técnica |
|-------------|----------------------|
| A. Não; o perfil abre pelo avatar | Como está. |
| B. Sim | Uma tela nova de perfil do entregador, que não foi desenhada. |

Situação atual: A. Referências: `domain/access.ts`, `features/entregas/EntregadorPage.tsx`.

### Decisão 5 — Existe o perfil "Cozinha"? Quais telas ele vê? (D-05)
| Alternativa | Consequência técnica |
|-------------|----------------------|
| A. Não existe; a cozinha usa o perfil de quem está logado | Como está. O aparelho da cozinha fica com a sessão de outra pessoa. |
| B. Existe, só com a tela da cozinha | Novo perfil na matriz, no banco e na autorização; tela inicial `/cozinha`; sessão de longa duração no aparelho. |
| C. A tela da cozinha não exige pessoa (aparelho fixo) | Autenticação por aparelho em vez de por pessoa; impacta a auditoria de "quem marcou pronto". |

Situação atual: A. Referências: `domain/access.ts`, `mocks/permissoes.ts`, `app/router.tsx`.

### Decisão 6 — Quem acessa Configurações? (D-06)
| Alternativa | Consequência técnica |
|-------------|----------------------|
| A. Só proprietários | Como está. |
| B. Proprietários e gerente (total ou parcial) | Mudar a matriz; se for parcial, definir quais abas, e a API precisa autorizar por seção. |

Situação atual: A. Referência: `domain/access.ts`.

### Decisão 7 — O gerente vê Financeiro e Relatórios? (D-07)
| Alternativa | Consequência técnica |
|-------------|----------------------|
| A. Vê parcialmente (matriz) | Definir o que é "parcial" (por exemplo, sem saldos bancários); a API filtra por permissão. |
| B. Não vê (padrão da tela de Permissões) | Mudar a matriz para 0. |
| C. Depende do interruptor "Ver financeiro e relatórios" | A permissão da tela passa a ser a fonte da regra; o menu é calculado a partir das permissões salvas (hoje não é). |

Situação atual: A no menu, B na tela de Permissões. Referências: `domain/access.ts`, `mocks/permissoes.ts`.

### Decisão 8 — As telas iniciais de caixa, atendente e entregador são as do design? (D-09)
| Alternativa | Consequência técnica |
|-------------|----------------------|
| A. Sim (Caixa do turno, Mesas, Minhas entregas) | Como está. |
| B. Cada perfil tem um painel próprio | Novas telas, não desenhadas; a API de painel precisa de versões por perfil. |
| C. Atendente e garçom com telas iniciais diferentes | Separar os perfis (ver C-06). |

Situação atual: A. Referência: `HOME_BY_PROFILE` em `domain/access.ts`.

### Decisão 9 — Escopo e telas do WhatsApp (D-13)
| Alternativa | Consequência técnica |
|-------------|----------------------|
| A. Fora do escopo | Nada a fazer. |
| B. Só link para abrir conversa (wa.me) com o cliente | Baixo custo; não exige integração com a Meta. |
| C. Avisos automáticos (pedido confirmado, saiu para entrega) | Integração com a API oficial do WhatsApp Business, modelos aprovados, custo por mensagem, fila de envio no backend. |
| D. Receber pedidos pelo WhatsApp | Integração completa e telas novas de atendimento; maior impacto. |

Situação atual: nada implementado.

### Decisão 10 — Como o funcionário recebe o código de acesso? (D-11)
| Alternativa | Consequência técnica |
|-------------|----------------------|
| A. Gerado pelo sistema e mostrado uma vez a um proprietário | Guardar só o hash; tela para mostrar e reemitir. |
| B. A própria pessoa cria no primeiro acesso | Fluxo de primeiro acesso, não desenhado. |
| C. Definido pelo proprietário no cadastro | Campo no cadastro; o proprietário conhece o código, o que enfraquece a auditoria. |

Situação atual: não gera código. "Esqueceu o código?" é só texto (NI). Referência: `features/cadastros/FuncionarioForm.tsx`.

### Decisão 11 — Taxa de entrega: por faixa de km ou por endereço? (ver também C-01)
| Alternativa | Consequência técnica |
|-------------|----------------------|
| A. Por faixa de distância da rota (Configurações: até 2 km R$ 6, 2–4 km R$ 8, 4–6 km R$ 10, 6–8 km R$ 12, acima de 8 km não entrega) | Integração com serviço de mapas para calcular a rota; custo por consulta; o endereço guarda a distância ou a taxa calculada. |
| B. Valor fixo por endereço do cliente (Clientes e cardápio: R$ 8, R$ 10, R$ 12) | Campo de taxa no endereço; alguém define a taxa ao cadastrar o endereço. |
| C. Por bairro | Tabela de bairros e taxas; não existe no design. |
| D. Valor único para toda entrega (o que `domain/entregas.ts` faz hoje: R$ 8) | Mais simples; não cobre distâncias diferentes. |

E à parte: **a taxa do motoboy é igual à taxa cobrada do cliente?** Configurações diz que "a taxa cobrada do cliente fica acumulada para o motoboy". O acerto calcula entregas × R$ 8,00.

Situação atual: as telas mostram A, B e D ao mesmo tempo; nenhum cálculo real. Referências: `features/configuracoes/ConfiguracoesPage.tsx`, `mocks/clientes.ts`, `mocks/cardapio.ts`, `domain/entregas.ts` (`TAXA_ENTREGA`).

### Decisão 12 — Playwright Test como dependência de desenvolvimento
**Aprovada.** 149 testes em `frontend/e2e` (ARQUITETURA 5.1).

### Decisão 13 — Início do backend (Node.js + PostgreSQL)
Autorização pendente. Depende das decisões de negócio deste documento. Não iniciado.

### Decisão 14 — Qual é a lista única de produtos e preços? (D-15)
| Alternativa | Consequência técnica |
|-------------|----------------------|
| A. Um cadastro único de produtos, usado por salão, balcão, cardápio e estoque | Unificar `catalogo`, `produtos` e `cardapio` numa única tabela; disponibilidade e preço vêm do mesmo lugar; promoções aplicadas por regra (decisão 2). |
| B. Cardápio do cliente com cadastro próprio (descrição, foto, ordem) ligado ao produto | Uma tabela de produto e outra de "exibição no cardápio"; mais flexível, com duas manutenções. |
| C. Listas separadas por canal | Mantém o desenho atual; alto risco de preço e disponibilidade divergentes. |

E a definir junto: tamanhos (G e M) como produtos separados ou variações; bordas e adicionais (ver seção 10).

Situação atual: C. Referências: `mocks/catalogo.ts`, `mocks/produtos.ts`, `mocks/cardapio.ts`, `mocks/estoque.ts`.

### Decisão 15 — O vale de funcionário sai do caixa do turno?
| Alternativa | Consequência técnica |
|-------------|----------------------|
| A. Sim, quando em dinheiro | O vale lança uma saída no caixa aberto; transação entre Funcionários e Caixa; o caixa precisa de um tipo de movimento "vale". |
| B. Não; o vale é registrado à parte | Como está; o dinheiro do vale não aparece no fechamento. |
| C. Depende da forma (dinheiro do caixa, Pix da conta) | Campo "forma" no vale; regra semelhante à compra paga na hora. |

Situação atual: B. Os dados do design registram "Vale em dinheiro, retirado do caixa da noite". Referências: `mocks/funcionarios.ts`, `services/mock/funcionarios.ts`.

### Decisão 16 — O pagamento em dinheiro de um pedido entra como venda no caixa do turno?
| Alternativa | Consequência técnica |
|-------------|----------------------|
| A. Sim, automaticamente | `pedidos.pay` lança o movimento "venda" no caixa aberto; transação; exige caixa aberto para receber em dinheiro. |
| B. Não; o caixa soma as vendas no fechamento | O caixa calcula as vendas a partir dos pedidos pagos no turno. |
| C. Pedidos de delivery em dinheiro entram pela devolução do motoboy, e os demais pelo pagamento | Combina A com a regra atual da devolução; precisa evitar contar duas vezes. |

Situação atual: não entra; o caixa mostra o total fixo do design ("14 pedidos pagos em dinheiro", R$ 412,50). Referências: `services/mock/pedidos.ts` (`pay`), `mocks/caixa.ts`.

---

## 5. Achados desta consolidação (C-01 a C-12)

Pontos encontrados ao revisar o código para este documento, que **não estavam registrados** nas divergências nem nas decisões. Ficam como perguntas para o Documento Mestre.

| ID | Achado | Onde | Pergunta para o Documento Mestre |
|----|--------|------|----------------------------------|
| C-01 | **Três fontes para a taxa de entrega.** Configurações tem faixas por km (R$ 6 a R$ 12); Clientes e cardápio têm taxa por endereço (R$ 8, R$ 10, R$ 12); a tela de Entregas e o acerto usam um valor fixo de R$ 8,00 para toda entrega. O pedido #1048 tem "taxa R$ 8,00" e o cliente Carlos tem endereço com taxa R$ 12,00. | `domain/entregas.ts` (`TAXA_ENTREGA`), `ConfiguracoesPage.tsx`, `mocks/clientes.ts`, `mocks/cardapio.ts` | Decisão 11, e se a taxa do motoboy é a mesma cobrada do cliente. |
| C-02 | **Fundo fixo e limite de despesa não estão ligados às Configurações.** O Caixa usa a constante `FUNDO_FIXO = 200`; o valor editado em Configurações não muda o Caixa. O limite "até R$ 150,00 por saída" aparece em Configurações e em Permissões, mas o diálogo de despesa do caixa aceita qualquer valor. | `domain/caixa.ts`, `features/caixa/CaixaPage.tsx`, `mocks/configuracoes.ts`, `mocks/permissoes.ts` | O limite bloqueia a despesa, pede autorização ou só avisa? |
| C-03 | **Permissão de desconto sem tela de desconto.** Permissões tem "Dar desconto em pedido", mas Receber pagamento não tem campo de desconto. | `mocks/permissoes.ts`, `features/pedidos/ReceberPagamentoPage.tsx` | Existe desconto? Em valor ou percentual? Precisa de motivo e de quem autorizou? |
| C-04 | **O painel não reflete a operação.** Todos os números do painel são fixos do design; criar, pagar ou recusar pedidos não muda o painel. | `services/mock/painel.ts`, `mocks/painel.ts` | Confirmar as fórmulas de cada indicador (faturamento, ticket médio, em aberto, resultado gerencial) para o backend calcular. |
| C-05 | **"Confirmar pedidos do cardápio antes de preparar" não tem efeito.** O interruptor fica em Configurações, mas o cardápio sempre cria o pedido como "Aguardando confirmação". | `ConfiguracoesPage.tsx`, `services/mock/pedidos.ts` (`create`) | Se desligado, o pedido vai direto para a cozinha? |
| C-06 | **Atendente e garçom no mesmo perfil.** Camila (atendente) e Paulo (garçom) são o perfil `atendente`; a equipe fictícia diz que a tela inicial de Camila é "Pedidos" e a de Paulo é "Mesas", mas o sistema leva os dois para Mesas. | `mocks/staff.ts`, `domain/access.ts` (`HOME_BY_PROFILE`) | São perfis diferentes? Com telas iniciais diferentes? |
| C-07 | **Motoboy padrão no quadro.** No quadro de pedidos, o botão de um delivery pronto é sempre "Enviar com Diego"; a escolha do motoboy só existe na tela de Entregas. | `domain/pedidos.ts` (`nextStep`, `entregadorPadrao`) | Quem escolhe o motoboy e onde? Existe fila ou rodízio? |
| C-08 | **Um caixa e um operador fixos.** O caixa tem um único turno aberto (Rafael, noite). A abertura registra sempre "Conferido por Rafael". Não há como dois caixas abertos ao mesmo tempo. | `services/mock/caixa.ts`, `mocks/caixa.ts` | Pode haver mais de um caixa aberto (balcão e delivery)? Quantos turnos por dia? |
| C-09 | **Nenhuma pessoa com perfil gerente.** A matriz tem o perfil gerente, mas a equipe do design não tem nenhum. | `mocks/staff.ts`, `mocks/permissoes.ts` | O restaurante tem gerente? |
| C-10 | **Borda cobrada à parte sem cadastro.** Na mesa 7, a conta tem "1x Borda de catupiry, R$ 6,90" como linha separada, mas não existe cadastro de borda ou adicional; no item, a borda é só uma observação. | `mocks/pedidos.ts` (pedido 1049) | Como funcionam bordas, adicionais e pizza meio a meio (preço)? |
| C-11 | **Nova promoção presa a um produto.** O formulário de promoção usa sempre a Pizza M marguerita e o preço normal fixo de R$ 52,90; trocar o produto é PB. | `features/produtos/PromocoesPage.tsx` (`PRECO_NORMAL`) | Promoção pode ter vários produtos? Combo? Percentual ou preço fixo? |
| C-12 | **Estoque e disponibilidade separados.** O interruptor "Disponível no cardápio" do Estoque não muda Produtos, e vice-versa. A Coca-Cola aparece "abaixo do mínimo" em Produtos (6 un) e continua vendável. | `services/mock/estoque.ts`, `services/mock/produtos.ts` | Produto abaixo do mínimo ou zerado fica indisponível automaticamente? |

---

## 6. Regras de negócio identificadas

Todas as regras abaixo estão em funções puras com testes (`frontend/src/domain/*.test.ts`), salvo indicação. São o que o código faz hoje, conforme o design; **não foram confirmadas pelo restaurante.**

### 6.1 Dinheiro e arredondamento
- Os cálculos sensíveis (pagamento, caixa, funcionários, contas) trabalham em **centavos inteiros** internamente e voltam para reais. Os valores trafegam como `number` em reais. Recomendação registrada: o backend deve usar centavos inteiros ou decimal (PENDÊNCIAS, riscos).

### 6.2 Pedidos (`domain/pedidos.ts`)
- **Tipos:** mesa, balcão, delivery.
- **Etapas:** aguardando confirmação → em preparo → pronto → em entrega (delivery) → concluído; ou recusado.
- **Próxima ação no quadro** (`nextStep`):
  - aguardando → "Confirmar e enviar à cozinha";
  - preparo → "Marcar como pronto";
  - pronto + delivery → "Enviar com Diego";
  - pronto + mesa → "Servido na mesa";
  - pronto + balcão → "Retirado pelo cliente".
- **Recusa:** exige motivo. Motivos do design: endereço fora da área de entrega, item indisponível, restaurante fechando, pedido duplicado, outro motivo.
- **Pedidos do cardápio** entram como "aguardando confirmação"; os do Novo pedido entram direto "em preparo".
- **Cozinha:** pedido em preparo há **12 minutos ou mais** fica destacado (`COZINHA_ATRASO_MIN`).
- **Numeração:** sequencial; o próximo pedido simulado é o #1053.
- **Conta da mesa:** pode ter linhas diferentes dos itens (ex.: borda cobrada à parte).
- **Adicionar itens a uma mesa** soma ao total; se o pedido estava concluído, volta para "em preparo".
- **Busca:** por número, onde, quem, cliente ou telefone.

### 6.3 Pagamento (`domain/pagamento.ts`)
- **Formas:** dinheiro, Pix, cartão de crédito, cartão de débito, vale-refeição.
- **Falta receber:** total − pago, nunca negativo.
- **Troco:** só em dinheiro; entregue − valor.
- **Não deixa registrar:**
  - pagamento quando o pedido já está quitado;
  - valor menor ou igual a zero;
  - valor maior que o que falta;
  - em dinheiro, valor entregue menor que o valor.
- **Divisão em partes iguais:** a última parte ajusta os centavos.

### 6.4 Caixa do turno (`domain/caixa.ts`)
- **Fundo fixo:** R$ 200,00, que fica na gaveta de um turno para o outro.
- **Movimentos:** abertura, vendas em dinheiro, dinheiro devolvido por motoboy, adição de troco (entra), sangria (sai, "não é despesa") e pagamento de despesa (sai).
- **Esperado na gaveta:** soma de todos os movimentos, incluindo o fundo fixo.
- **Diferença:** encontrado − esperado. Abaixo de 1 centavo conta como "conferiu".
- **Fechamento com diferença:** a diferença não impede fechar, mas exige três coisas: o motivo ("sei o motivo" com justificativa escrita, ou "não sei"), mais a ciência marcada.
- **Movimento a retirar:** tudo o que passa do fundo fixo.
- **Abrir o caixa:** se o fundo contado for diferente de R$ 200,00, a tela pede para avisar um proprietário. Não bloqueia.

### 6.5 Entregas e acerto (`domain/entregas.ts`)
- **Taxa por entrega:** R$ 8,00, fixa no código (ver C-01).
- **Total da entrega:** produtos + taxa.
- **Dinheiro:** o motoboy recebe do cliente e **devolve o valor integral ao caixa**. As taxas dele não saem dessa devolução.
- **Troco que o motoboy leva:** nota do cliente − total.
- **Dinheiro pendente:** entregas na rua ou entregues e ainda não devolvidas.
- **Taxas do dia:** (entregas anteriores + entregas do dia) × R$ 8,00.
- **Acerto:** só libera quando todo o dinheiro já voltou ao caixa e não há entregas abertas. Pode ser pago pelo caixa (lança saída) ou por Pix.
- **Folga:** motoboy de folga não pode ser escolhido.

### 6.6 Financeiro (`domain/financeiro.ts`)
- **Situação da conta:**
  - paga;
  - vencida (antes de hoje);
  - vence hoje;
  - vence em 1 ou 2 dias (aviso);
  - a vencer.
- **Filtros:** vencidas, próximos 7 dias, todas, pagas.
- **Possível duplicidade:** mesmo fornecedor, mesmo valor (diferença menor que 0,5 centavo) e mesmo vencimento. Só avisa, não bloqueia.
- **Parcelas** (regra no serviço simulado `services/mock/financeiro.ts`, `novaConta`, sem teste em `domain/`):
  - o valor é dividido igualmente entre as parcelas;
  - cada parcela fica 30 dias depois da anterior na contagem de dias, mas a data mostrada é sempre a do primeiro vencimento;
  - cada parcela é arredondada para 2 casas, e a última não ajusta os centavos: a soma pode diferir do total.

  Prazo e arredondamento das parcelas precisam ser definidos para o backend.
- **Despesa não paga** vira conta a pagar.
- **Saldos bancários:** são sempre "informados" por uma pessoa; o sistema não acessa banco. Sem atualização há mais de 7 dias, o saldo aparece como desatualizado.
- **Painel:**
  - o resultado gerencial é faturamento − despesas registradas (o design diz: "não é lucro nem saldo");
  - a projeção mostra o que falta para cobrir as contas com o saldo informado, como estimativa.

### 6.7 Compras com nota fiscal (`domain/compras.ts`)
- Item da nota sem produto vinculado no estoque é "item novo" e **bloqueia** a continuação até ser criado.
- Recebido abaixo do que diz a nota gera falta, com o valor da falta; recebido acima conta como sobra.
- Ao confirmar, cada parcela escolhida vira uma conta a pagar (`compras.confirmarCompra`). A entrada no estoque não acontece (PB).

### 6.8 Estoque (`domain/estoque.ts`)
- Unidades em `un` ou `kg` (kg com 3 casas).
- Abaixo do mínimo quando a quantidade é menor que o mínimo.
- A contagem registra o ajuste (contado − sistema) como movimentação.
- Bebidas têm "baixa automática" a cada venda (só indicada; não acontece, PB).
- Ingredientes não aparecem no cardápio digital.

### 6.9 Funcionários (`domain/funcionarios.ts`)
- Vale e consumo aumentam o saldo devido; desconto diminui.
- **O desconto no acerto nunca passa do saldo;** o resto fica para o próximo período.
- Refeições normais do turno não geram cobrança (texto da tela). Não é folha de pagamento.

### 6.10 Clientes
- A restrição completa só aparece para proprietário e gerente; o atendente vê só a orientação curta. É **regra de exibição**: o dado chega à tela de qualquer perfil (A-02).
- Telefone válido com DDD: pelo menos 10 dígitos.

### 6.11 Cardápio do cliente
- Produto indisponível ou fora do horário de venda aparece, mas não pode ser pedido.
- Horários do design: almoço das 11h às 15h (refeições); noite das 18h às 23h30 (pizzas). Fechado na segunda à noite (Configurações).
- O telefone é obrigatório, com DDD.

### 6.12 Promoções
- Só aparecem dentro das datas, no horário de venda e enquanto os produtos estiverem disponíveis (texto da tela; não há cálculo de vigência).
- O preço da promoção precisa ser menor que o preço normal.
- Datas no formato dd/mm/aaaa; data final opcional.

### 6.13 Relatórios
- Variação percentual com 1 casa decimal.
- Planilha CSV com separador `;` e UTF-8 com BOM, para abrir no Excel em português.

---

## 7. Fluxos operacionais existentes

Cada fluxo abaixo funciona de ponta a ponta na mesma aba do navegador e tem teste automático em `frontend/e2e` (ARQUITETURA 5.1).

### 7.1 Pedido de mesa (garçom)
1. Mapa de mesas → mesa livre abre o Novo pedido com a mesa escolhida; mesa ocupada abre o pedido da mesa.
2. Novo pedido: escolher produtos, quantidade e observação; opção "Imprimir comanda na cozinha" (só marcada, sem impressão real); "Enviar para preparo".
3. O pedido aparece no Quadro e na Cozinha "em preparo".
4. Cozinha marca "Pronto" → Quadro: "Servido na mesa".
5. Na mesa, o garçom adiciona itens (vão para a cozinha e somam no total).
6. "Mesa pediu a conta" → Receber pagamento (formas, divisão, troco) → pedido concluído, mesa livre.

Teste: `e2e/pedidos.spec.ts` (mesa 7), `e2e/responsivo.spec.ts`.

### 7.2 Pedido de balcão
Novo pedido "Balcão" com o nome para chamar → preparo → pronto → "Retirado pelo cliente".

### 7.3 Pedido de delivery feito pela equipe
Novo pedido "Delivery" (cliente fixo do design, Luciana, taxa R$ 8,00) → preparo → pronto → "Enviar com Diego" no Quadro, ou envio com escolha do motoboy na tela de Entregas (estados separados, A-05).

### 7.4 Pedido pelo cardápio do cliente
Cardápio → carrinho → entrega ou retirada → endereço (casa ou trabalho, com taxa) → pagamento (Pix, dinheiro com troco, cartão) → telefone → "Fazer pedido" → entra no Quadro como "Aguardando confirmação" → a equipe confirma ou recusa com motivo.

Teste: `e2e/pedidos.spec.ts`.

### 7.5 Entrega e acerto com motoboy
1. Entregas: pedido pronto → escolher motoboy (folga bloqueada) → "Enviar".
2. Entregador, no celular: "Entreguei e recebi R$ X".
3. Entregas: "Receber dinheiro" do motoboy → lança "Dinheiro devolvido" no Caixa.
4. Acerto das taxas, liberado só depois da devolução: pelo caixa (saída) ou por Pix.

Teste: `e2e/entregas.spec.ts`.

### 7.6 Caixa do turno
Abrir (conferir fundo fixo) → movimentar (troco, sangria, despesa, com "Desfazer") → "Fechar caixa" → contar a gaveta → diferença (motivo, justificativa, ciência) → fechado (resumo, movimento a retirar, histórico) → abrir o próximo turno.

Teste: `e2e/caixa.spec.ts`.

### 7.7 Compra com nota fiscal
Importar XML (simulado: sempre a NF-e 4907) → conferir itens (quantidade recebida, criar item novo, faltas) → escolher as parcelas em boleto → confirmar → contas a pagar criadas no Financeiro.

Teste: `e2e/compras-financeiro.spec.ts`.

### 7.8 Compra paga na hora
Fornecedor, valor, o que foi comprado e forma de pagamento → dinheiro do caixa (saída no caixa) ou Pix e cartão (despesa paga no financeiro) → aparece no histórico do fornecedor.

Teste: `e2e/compras-financeiro.spec.ts`.

### 7.9 Contas a pagar
Nova conta (fornecedor, valor, vencimento, parcelas, linha digitável, repetir todo mês, aviso de duplicidade) → lista com filtros → "Marcar como paga" (valor, data, conta) com "Desfazer" → "Copiar linha digitável".

### 7.10 Estoque e contagem
Estoque (filtros, abaixo do mínimo) → item → contagem (± por unidade; kg com 3 casas) → salvar → movimentação "Contagem" registrada.

### 7.11 Funcionários
Registrar vale ou consumo → saldo pendente → "Fazer acerto" (desconto limitado ao saldo).

Teste: `e2e/gestao.spec.ts`.

### 7.12 Acesso
Escolher a pessoa → código de 4 números → tela inicial do perfil → "Trocar de pessoa".

Teste: `e2e/acesso.spec.ts`.

---

## 8. Dependências entre módulos

### 8.1 Como está hoje
Cada serviço simulado tem o próprio estado em memória. As ligações que existem foram feitas dentro dos serviços, e as que faltam **não foram simuladas** para não esconder a divergência (ARQUITETURA 3.4.1).

```
                    ┌────────────┐
  Cardápio cliente ─►│  PEDIDOS   │◄─ Novo pedido / Mesas
                    │  (quadro)  │
                    └─────┬──────┘
           pronto ◄───────┤ Cozinha marca pronto (mesmo estado)
                          │
     ╳ separado ╳         │ pagamento ╳ não lança no caixa
  ┌──────────────┐        ▼
  │  ENTREGAS    │   ┌──────────┐
  │ (estado      │──►│  CAIXA   │◄── Compra paga na hora (dinheiro)
  │  próprio)    │   │ do turno │
  └──────────────┘   └──────────┘
   devolução e acerto      ╳ despesa do caixa não vai ao financeiro
   pelo caixa lançam       ╳ vale de funcionário não sai do caixa
   no caixa
                   ┌────────────┐
  Compra com NF ──►│ FINANCEIRO │◄── Compra paga na hora (Pix, cartão)
  (parcelas)       └────────────┘◄── Despesa não paga vira conta
        │
        ╳ não dá entrada no estoque
        ▼
   ┌──────────┐   ╳ separados   ┌──────────┐   ╳ separados   ┌──────────┐
   │ ESTOQUE  │ ─────────────── │ PRODUTOS │ ─────────────── │ CARDÁPIO │
   └──────────┘                 └──────────┘                 └──────────┘
```
`╳` = ligação que a operação real precisa, mas que hoje não existe.

### 8.2 Tabela de operações que cruzam módulos

Reproduz ARQUITETURA 3.4.1, que é a fonte.

| Operação | Módulos | Hoje | O backend precisa | Decisão relacionada |
|----------|---------|------|-------------------|---------------------|
| Receber dinheiro do motoboy | Entregas → Caixa | Marca devolvido e lança no caixa | Transação | — |
| Acerto com motoboy pelo caixa | Entregas → Caixa | Lança a saída | Transação | 11 (valor da taxa) |
| Compra paga na hora | Fornecedores → Caixa ou Financeiro | Lança e registra no fornecedor | Transação | — |
| Confirmar compra com nota | Compras → Financeiro (+ Estoque) | Cria as contas, uma a uma; não dá entrada no estoque | Transação única com entrada no estoque | — |
| Despesa não paga | Financeiro | Cria a conta | Transação | — |
| Despachar e entregar pedido | Pedidos ↔ Entregas | Estados separados | Entrega como estado do pedido | C-07 |
| Pagamento do pedido | Pedidos → Caixa | Não lança no caixa | Regra central | 16 |
| Despesa paga pelo caixa | Caixa → Financeiro | Fica só no caixa | Lançar no financeiro | C-02 |
| Vale de funcionário | Funcionários → Caixa | Fica só em Funcionários | A definir | 15 |
| Pedido pelo cardápio | Pedidos → Clientes | Não cadastra o cliente | Regra central | — |
| Disponibilidade do produto | Produtos ↔ Estoque ↔ Catálogo ↔ Cardápio | Listas separadas | Cadastro único | 14, C-12 |
| Mesas ocupadas | Pedidos ↔ Mesas | Duas listas | Derivar dos pedidos abertos | D-14 |
| Fechar caixa | Caixa | Guarda o fechamento | Registro com usuário, data e hora | — |
| Salvar permissões | Permissões ↔ Acesso | Não muda o menu | Autorização no backend | 7 |
| Painel | Pedidos, Caixa, Financeiro → Painel | Números fixos | Agregação no backend | C-04 |
| Baixa automática de bebidas | Pedidos → Estoque | Não acontece | Regra central | C-12 |

---

## 9. Funcionalidades simuladas e pendentes de backend

### 9.1 Simuladas (SIM)
Funcionam na tela com dados do design e se perdem ao recarregar. Inclui todos os fluxos da seção 7. Itens com simulação específica:

| Elemento | Como é simulado | Referência |
|----------|-----------------|------------|
| Código de acesso | Qualquer código de 4 números entra, exceto `0000` | `services/mock/auth.ts` |
| Sessão | Guarda só o id da pessoa no `sessionStorage` | `services/mock/auth.ts` |
| Importar XML da NF-e | Escolhe o arquivo, mas usa sempre a NF-e 4907 | `services/mock/compras.ts` |
| Ler código de barras | Abre sempre a Coca-Cola 2 L | `features/estoque/EstoquePage.tsx` |
| Acompanhamento do pedido no cardápio | Ilustrativo | `CardapioClientePage.tsx` |
| Relógio e datas | Fixos em 28/11/2026, 20h40 | `mocks/*.ts` (A-06) |
| Contadores do menu e sino de avisos | Valores fixos do design | `AppShell.tsx` |
| Painel | Números fixos (C-04) | `mocks/painel.ts` |
| Saldos bancários | Informados por pessoa; nunca lidos do banco | `services/mock/financeiro.ts` |
| Impressoras | Situação ilustrativa | `mocks/configuracoes.ts` |
| Configurações | Salvas até recarregar; não mudam o resto do sistema | `services/mock/configuracoes.ts` |
| Permissões | Salvas até recarregar; não mudam o menu | `services/mock/permissoes.ts` |

### 9.2 Pendentes de backend (PB) — a tela avisa "ainda não disponível"
- **Pedidos:**
  - escolher outras datas no histórico;
  - imprimir e reimprimir a comanda;
  - imprimir cupom;
  - atualização em tempo real entre aparelhos.
- **Caixa:**
  - despesa do caixa enviada ao financeiro;
  - imprimir o resumo do fechamento.
- **Entregas:**
  - mapa e ligar para o cliente (entregador);
  - histórico de entregas e pagamentos.
- **Financeiro:**
  - comprovante de despesa (foto ou arquivo);
  - registrar movimento bancário (transferência ou retirada);
  - copiar a linha digitável no painel.
- **Compras e estoque:**
  - cadastrar fornecedor;
  - entrada no estoque ao confirmar a nota;
  - baixa automática pelas vendas.
- **Produtos:**
  - novo produto;
  - trocar foto;
  - adicionar ou trocar produto de uma promoção.
- **Clientes:** editar cliente.
- **Usuários:** convidar usuário.
- **Configurações:**
  - imprimir teste;
  - QR code do cardápio e "Baixar QR";
  - nova categoria de despesa.

### 9.3 Incompletas (INC) e não implementadas (NI)
- **INC:**
  - "Trocar" cliente no Novo pedido (leva a Clientes sem trazer a escolha de volta);
  - mesas 2, 5 e 9 sem itens detalhados (D-10).
- **NI:**
  - "Esqueceu o código?";
  - "Usar outro endereço" no cardápio;
  - arrastar para ordenar produtos (A-10);
  - WhatsApp (D-13).

### 9.4 Pendências P0 (antes de qualquer uso real)
1. Autenticação real: PIN com hash, limite de tentativas, bloqueio, sessão assinada com expiração.
2. Autorização no backend por perfil e permissão.
3. Persistência: API + PostgreSQL.
4. Auditoria de operações sensíveis (quem fechou caixa, recusou pedido, deu desconto, marcou conta paga).
5. Transações nas operações que cruzam módulos (seção 8.2).

As pendências P1 e P2 completas estão em `docs/PENDENCIAS_IMPLEMENTACAO.md`, seção 2.

---

## 10. Lacunas entre o design e a produção

O que o sistema real vai precisar e o design **não desenhou** ou deixou em aberto. Separado em lacunas técnicas, que vão existir de qualquer forma, e lacunas de regra de negócio, que dependem do restaurante.

### 10.1 Lacunas técnicas (já registradas nas pendências)
| Lacuna | Referência |
|--------|------------|
| Autenticação, autorização e sessão reais | A-01, A-02, P0 1 e 2 |
| Persistência e transações | A-03, P0 3 e 5 |
| Registro de quem fez cada operação sensível | P0 4 |
| Tempo real entre aparelhos (quadro, cozinha, garçom, cardápio) | P1 8 |
| Datas e horários reais | A-06, P1 12 |
| Impressão térmica (comanda, cupom, resumo do caixa): modelo e via de conexão | A-07, P1 10 |
| Leitura do XML da NF-e e entrada no estoque | A-07, P1 9 |
| Cálculo da taxa pela rota (serviço de mapas) | A-07, P1 11 |
| Domínio definitivo, QR code do cardápio, dados reais do restaurante (CNPJ, endereço) | A-12, P1 17 |
| Testes em aparelhos e navegadores reais | P2 19 |

### 10.2 Lacunas de regra de negócio (não desenhadas; perguntas)
Não aparecem no design. Ficam aqui como perguntas, sem suposição de resposta.

| Tema | Pergunta | Onde a falta aparece |
|------|----------|----------------------|
| Cancelamento | Pode cancelar um item já enviado à cozinha? Um pedido já pago? Quem pode? Há estorno? | Só existe "recusar" antes do preparo |
| Desconto | Ver C-03 | Permissões |
| Taxa de serviço e gorjeta | O salão cobra taxa de serviço (por exemplo, 10%)? Gorjeta entra no caixa? | Não há campo em Receber pagamento |
| Documento fiscal | O restaurante emite NFC-e ou cupom fiscal? Integrado ao sistema? | "Imprimir cupom" é PB, sem definição fiscal |
| Pizza meio a meio, tamanhos, bordas, adicionais | Ver C-10 e decisão 14 | Pedido 1049 |
| Comanda individual por pessoa na mesa | A conta divide só em partes iguais; há divisão por item? | Receber pagamento (`dividir`) |
| Horários e feriados | Exceções de funcionamento (feriado, evento)? | Configurações só tem os dias da semana |
| Encomendas e eventos | Existe pedido com data futura? (o design cita "Evento da Igreja Matriz, encomenda de 40 pizzas, metade paga" em contas a receber) | `mocks/financeiro.ts` (`RECEBER`) |
| Contas a receber | Como entram (cartão a receber, vale, encomenda)? Há baixa quando recebe? | A aba é só leitura |
| Vendas a prazo ou fiado | Cliente pode pagar depois? | Não há forma de pagamento "a prazo" |
| Vários caixas | Ver C-08 | Caixa |
| Área de entrega | O limite de 8 km é a regra? Bairros fora da área? | Configurações; motivo de recusa "fora da área" |
| Folha e escalas | O sistema registra escala de motoboys (folga) e de funcionários? | Folga do Sérgio é fixa no dado |
| Fidelidade, cupons | Existe? | Não aparece |
| LGPD | Quanto tempo guardar dados de clientes? Quem pode exportar? | Clientes, Relatórios |

---

## 11. Mapa de referências

### 11.1 Código (`frontend/src`)
| Pasta ou arquivo | O que contém |
|------------------|--------------|
| `domain/*.ts` | Tipos e regras puras: `painel`, `pedidos`, `pagamento`, `caixa`, `entregas`, `financeiro`, `compras`, `estoque`, `funcionarios`, `relatorios`, `access`, `permissoes`, `produtos`, `clientes`, `fornecedores`, `catalogo`, `cardapio`, `configuracoes`, `user` |
| `domain/*.test.ts` | Testes das regras puras (Vitest) |
| `mocks/*.ts` | Todos os dados fictícios do design (17 arquivos) |
| `services/contracts/*.ts` | 18 contratos de serviço: o rascunho da API |
| `services/mock/*.ts` | Implementações em memória; ligações entre módulos que existem hoje |
| `services/mock/contratos.test.ts` | Testes dos contratos simulados (incluindo D-14) |
| `services/index.ts` | Ponto único de troca de mock por HTTP |
| `features/<módulo>/` | Telas |
| `app/router.tsx`, `app/guards.tsx`, `app/session.tsx` | Rotas, bloqueio por perfil, sessão de demonstração |
| `components/layout/AppShell.tsx` | Menu, trilho, barra inferior, perfil |

### 11.2 Testes de ponta a ponta (`frontend/e2e`)
`acesso`, `pedidos`, `caixa`, `compras-financeiro`, `entregas`, `gestao`, `responsivo` (30 rotas × 4 larguras), `toque` (Pixel 7). Detalhe em ARQUITETURA 5.1.

### 11.3 Documentos (`docs/`)
| Documento | Use para |
|-----------|----------|
| `AUDITORIA_FRONTEND.md` | Achados A-01 a A-13 e evidências; histórico das revisões |
| `PENDENCIAS_IMPLEMENTACAO.md` | Lista priorizada P0, P1 e P2; riscos |
| `MATRIZ_FUNCIONALIDADES.md` | Estado de cada botão e campo, tela por tela |
| `ARQUITETURA_FRONTEND.md` | Contratos, estado, operações entre módulos, testes |
| `RELATORIO_CONVERSAO.md` | Como o design virou código; o que mudou em relação ao design |

### 11.4 Como confrontar com o Documento Mestre
Para cada item das seções 3, 4, 5 e 10.2, registrar:
1. a regra real do restaurante;
2. se confirma o design, o código, ou nenhum dos dois;
3. se muda algum cálculo de `domain/` (só com autorização);
4. qual tabela ou operação do backend ela afeta (seção 8.2).
