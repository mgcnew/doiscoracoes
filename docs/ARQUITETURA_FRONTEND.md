# Arquitetura do frontend — Dois Corações

## 1. Stack

| Item | Versão | Por quê |
|------|--------|---------|
| React | 19.3 | Exigido. |
| TypeScript | 6.0 (`strict`, `noUncheckedIndexedAccess`, `noUnusedLocals/Parameters`, `erasableSyntaxOnly`) | Exigido em modo estrito. A 7.0 ainda não é suportada pelo `typescript-eslint`. |
| Vite | 8.4 | Exigido. |
| Tailwind CSS | 4.3 (`@tailwindcss/vite`) | Exigido. Tokens no bloco `@theme` de `src/index.css`. |
| React Router | 8.5 (`createBrowserRouter`) | Navegação e guardas. |
| @fontsource (Figtree, Bricolage Grotesque) | 5.3 | Fontes locais: não dependem do Google Fonts e funcionam offline num futuro PWA. |
| ESLint 10 + typescript-eslint (strict) + react-hooks + react-refresh | — | Verificação estática. |
| Vitest | 5.1 | Testes das regras puras de `domain/` e `lib/` e dos contratos simulados. |
| Playwright Test | 1.64.1 (fixa) | Testes de ponta a ponta no build de produção (`frontend/e2e`). Só desenvolvimento: não entra no pacote. Fixada na versão cujo Chromium já estava baixado na máquina de desenvolvimento. |

**Dependências de execução:** só React, React DOM, React Router e as fontes. Não há biblioteca de estado, de ícones, de formulários, de datas nem de gráficos: os ícones são os paths SVG do próprio design e o gráfico é feito em HTML/CSS, como no artboard.

## 2. Estrutura de diretórios

```
frontend/
├─ index.html                 meta viewport, theme-color, favicon
├─ public/favicon.png
├─ vite.config.ts             alias @ → src, configuração do Vitest
├─ tsconfig*.json             modo estrito
├─ eslint.config.js
└─ src/
   ├─ main.tsx / App.tsx      providers: sessão, toast e roteador
   ├─ index.css               Tailwind + tokens da Direção visual + regra de toque 44 px
   ├─ app/                    roteador, guardas, sessão simulada, carregamento sob demanda
   ├─ components/
   │  ├─ ui/                  design system: Button, Card, StatusPill, Banner, Field, Modal,
   │  │                       Toast, Selectors (Segmented, Chips, Switch, Stepper, Radio…), States
   │  └─ layout/              AppShell (menu, trilho, barra inferior), Page, PageHeader, Logo
   ├─ features/<módulo>/      telas por domínio (painel, pedidos, caixa, financeiro…)
   │  └─ cadastros/           formulários em painel lateral (despesa, conta, funcionário, cliente)
   ├─ domain/                 tipos e REGRAS PURAS (sem React), com testes *.test.ts
   ├─ services/
   │  ├─ contracts/           interfaces que as telas usam (sem URL nem fetch)
   │  ├─ mock/                implementações em memória
   │  └─ index.ts             ponto único de escolha da implementação
   ├─ mocks/                  TODOS os dados fictícios do Claude Design
   ├─ hooks/                  useResource (carregando/erro/pronto), useOrders, usePending
   ├─ lib/                    formatação pt-BR, datas, área de transferência, download, cx
   └─ assets/brand/           logo otimizada (WebP 56 KB) + original (PNG 1,4 MB)
```

## 3. Decisões de arquitetura

### 3.1 Uma rota por módulo, responsiva
Os artboards por dispositivo (desktop, tablet, celular) viraram **breakpoints da mesma rota**:

| Largura | Navegação | Composição |
|---------|-----------|------------|
| < 768 px (`md`) | Cabeçalho + barra inferior por perfil | Composição do artboard 390 |
| 768–1279 px | Trilho de ícones 76 px | Composição desktop empilhada (artboard 768) |
| ≥ 1280 px (`xl`) | Menu lateral 256 px | Composição do artboard 1440 |

Quando a composição muda muito entre celular e desktop (Painel, Estoque, Caixa), a página monta dois blocos e mostra um ou outro com `md:hidden` / `hidden md:block`. Os dois usam os mesmos dados e o mesmo estado.

Telas de função ficam fora do menu lateral: **Cozinha** (tela cheia), **Cardápio do cliente** (pública) e **Acesso**.

### 3.2 Regras fora da apresentação
Os cálculos com dinheiro e as regras de fluxo ficam em `src/domain/*.ts`, como funções puras com testes. Os componentes só chamam essas funções.

| Arquivo | Regras |
|---------|--------|
| `painel.ts` | ticket médio, resultado gerencial, percentuais, projeção, gráfico |
| `pedidos.ts` | etapas do quadro, próxima ação, filtros, conta |
| `pagamento.ts` | falta receber, troco, validação, divisão em partes (em centavos) |
| `caixa.ts` | esperado na gaveta, diferença, movimento a retirar, quando pode fechar |
| `entregas.ts` | valor integral a devolver, taxas, liberação do acerto |
| `financeiro.ts` | situação da conta, filtros, totais, possível duplicidade |
| `compras.ts` | conferência da nota, faltas, bloqueio por item novo |
| `estoque.ts` | mínimo, ajuste de contagem, formatação kg com 3 casas |
| `funcionarios.ts` | saldo, desconto limitado ao saldo |
| `relatorios.ts` | variação, CSV |
| `access.ts` | perfis, módulos, matriz de acesso, barras inferiores, tela inicial por perfil |

Os valores monetários são `number` em reais, e as operações sensíveis a centavos arredondam para inteiros. **Para o backend, recomenda-se trafegar centavos (inteiros) ou decimal em string.**

### 3.3 Serviços e contratos
- As telas falam com `services.<domínio>` (`src/services/index.ts`).
- Cada domínio tem uma interface em `services/contracts/` e uma implementação `mock/` em memória.
- Os estoques que precisam ser vistos por várias telas (pedidos, caixa, entregas, financeiro, estoque) usam um *store* simples com assinatura (`services/mock/store.ts`) lido via `useSyncExternalStore`. Isso imita o "tempo real" (quadro ↔ cozinha ↔ garçom) dentro de uma aba.
- Os tipos que os contratos usam ficam em `domain/`, nunca em `mocks/`: os mocks importam os tipos, não o contrário.
- Para ler um serviço com `snapshot/subscribe`, as telas usam `useLive(services.<domínio>)` (`hooks/useLive.ts`) ou o hook do módulo (`useOrders`, `useFinanceiro`, `useEntregas`).
- Serviços só de leitura devolvem `Promise` e são lidos com `useResource`, que dá os estados carregando e erro. A tela carrega no componente exportado e desenha o conteúdo num componente interno que recebe os dados prontos.
- Fluxos que mexem em mais de um domínio ficam no serviço, não na tela. Exemplos: `fornecedores.registrarCompraNaHora` e `compras.confirmarCompra`. A lista completa está em 3.4.1.
- **Nenhuma tela lê `@/mocks` direto.** Só os testes de `domain/*.test.ts` importam os mocks, como dados de exemplo das regras puras.

| Formato | Serviços |
|---------|----------|
| `snapshot/subscribe` (estado compartilhado) | pedidos, caixa, entregas, financeiro, estoque, clientes, funcionários, fornecedores |
| `Promise` (leitura) | auth, equipe (com mudanças que devolvem a pessoa salva), produtos e promoções (catálogo único em centavos, `domain/produtos.ts`), painel, relatórios, configurações, catálogo, cardápio, compras; em pedidos: `history`, `mesas`, `motivosRecusa`, `contextoNovoPedido` |

Dados de apoio que não mudam com as operações (dados do turno, motoboys, contas a receber, categorias) ficam no estado do serviço do próprio módulo, para a tela não precisar de outra chamada.
- **Não existem endpoints fictícios nem `fetch` falso.**

**Para integrar o backend:**
1. Criar `services/http/<dominio>.ts` implementando a mesma interface (usar `fetch` com base em `import.meta.env.VITE_API_URL`).
2. Trocar a implementação em `services/index.ts`.
3. Para os contratos com `snapshot/subscribe` (pedidos, caixa, entregas, financeiro, estoque), a implementação HTTP mantém um cache local e assina WebSocket ou SSE.
4. Os dados de apoio que hoje vêm junto do estado (por exemplo `caixa.info`, `entregas.riders`, `financeiro.receber`) podem virar chamadas próprias na API, desde que a implementação HTTP monte o mesmo estado.

### 3.4 Estado
- Estado de tela: `useState` local.
- Estado compartilhado entre telas: os *stores* dos serviços simulados.
- Sessão: `SessionProvider` usa `services.auth` (`restoreSession`, `startSession`, `endSession`) e não desenha as rotas até saber se há sessão. Duas implementações, escolhidas em `services/index.ts` por `VITE_API_URL`: o mock guarda só **qual pessoa** foi escolhida (`sessionStorage`, chave `dc.demo.userId`) e não é autenticação; a HTTP (`services/http/auth.ts`, ativa com `npm run dev:api`) confere o PIN no backend e guarda o token da sessão (`sessionStorage`, chave `dc.sessao`). Com PIN provisório, a tela de entrada pede o código novo duas vezes antes de continuar (D-11). A tela inicial do atendente segue a escolha salva no backend (`homePathOf`, C-06). Os testes de ponta a ponta continuam no modo simulado.
- Mensagens rápidas: `ToastProvider` (5 s, com "Desfazer").

Não foi adicionada biblioteca de estado: a complexidade atual não justifica.

#### 3.4.1 Operações que cruzam módulos

Nos mocks, cada serviço tem o próprio estado em memória. As operações abaixo mexem em mais de um módulo, ou deveriam mexer. **Não foi criada sincronização artificial entre os mocks para esconder isso.** No backend, cada uma precisa de uma transação ou de uma regra central.

| Operação | O que o mock faz hoje | O que o backend precisa |
|----------|----------------------|-------------------------|
| Receber dinheiro do motoboy (`entregas.receberDinheiro`) | Marca as entregas como devolvidas e lança "Dinheiro devolvido" no caixa | Transação: entregas + movimento de caixa do turno aberto |
| Acerto com motoboy pelo caixa (`entregas.acertar`) | Lança a saída no caixa | Transação: acerto + movimento de caixa |
| Compra paga na hora (`fornecedores.registrarCompraNaHora`) | Saída no caixa (dinheiro) ou despesa paga no financeiro (Pix ou cartão), mais a compra no fornecedor | Transação: compra + caixa ou financeiro |
| Confirmar compra com nota (`compras.confirmarCompra`) | Cria uma conta a pagar por parcela, uma de cada vez | Transação única: contas + entrada no estoque (hoje a entrada no estoque não acontece) |
| Despesa não paga (`financeiro.registrarDespesa`) | Também cria a conta a pagar | Transação: despesa + conta |
| Despachar e entregar pedido | Entregas e Quadro de pedidos têm estados separados (AUDITORIA A-05) | Uma fonte só: a entrega é um estado do pedido |
| Pagamento do pedido (`pedidos.pay`) | Conclui o pedido; **não** lança a venda em dinheiro no caixa | Regra central: pagamento em dinheiro vira movimento do caixa do turno |
| Despesa paga pelo caixa (`caixa.registrar`, tipo despesa) | Fica só no caixa | Lançar também no financeiro (o diálogo diz que vai) |
| Vale de funcionário (`funcionarios.registrar`) | Fica só no funcionário, embora o design diga "retirado do caixa" | Decidir se o vale sai do caixa (Documento Mestre) |
| Pedido pelo cardápio do cliente (`pedidos.create`, origem cardápio) | Cria o pedido; **não** cadastra o cliente | O cadastro de cliente diz que é criado sozinho: regra central |
| Disponibilidade do produto | Produtos, Estoque, Catálogo do salão e Cardápio do cliente têm listas separadas (D-15) | Um cadastro de produto só, com disponibilidade calculada |
| Mesas ocupadas | Mapa do garçom e Novo pedido usam listas diferentes (D-14) | Ocupação derivada dos pedidos abertos |
| Fechar caixa (`caixa.fechar`) | Guarda o fechamento; o histórico mostra o novo fechamento só na tela | Gravar o fechamento com usuário, data e hora (auditoria P0) |
| Permissões por pessoa (`equipe.alterar`) | Com `dev:api`, grava no backend e vale na próxima ação. Menu, abas e rotas seguem o perfil e as permissões (`podeVer`, `PERMISSAO_DO_MODULO` em `domain/user.ts`): Financeiro e Relatórios pedem `fin_ver`, Caixa pede `cx_proprio` ou `cx_outros`, a Cozinha pede `coz_preparo`. A sessão é relida quando o aparelho volta a ficar visível | Cada rota do backend confere a permissão quando o módulo existir |

### 3.5 Acesso por perfil
- `domain/access.ts` traduz a matriz "Quem vê o quê" da Arquitetura (2 completo, 1 parcial, 0 sem acesso).
- `RequireUser` manda para `/entrar` quem não escolheu uma pessoa.
- `RequireModule` mostra "não está no seu perfil" quando a matriz é 0.
- **Isto é organização de interface, não segurança.** Toda autorização deve ser repetida no backend.

### 3.6 Design system
- Tokens (cores, tipografia em px, raios, sombras) em `@theme`, nomeados pelo papel (`wine`, `band`, `est-line`, `warn-ink`…) e retirados da Direção visual.
- Componentes em `components/ui`. A rota `/design-system` mostra todos, com os componentes reais.
- **Toque:** em `pointer: coarse`, botões, abas e rádios têm no mínimo 44 px; interruptores ganham área invisível de 44 px. Com mouse, ficam as medidas do design.
- **Situação = cor + texto (+ ícone nos avisos).** Estimativas sempre com borda tracejada azul (`EstimateCard`).

### 3.7 Carregamento
Cada tela é carregada sob demanda (`app/lazyPage.tsx`), com o estado "carregando" do design enquanto baixa.

**Esqueleto só quando a espera é de verdade.** O esqueleto (`EsqueletoPagina`, `LoadingRows`, `Bloco`) fica invisível nos primeiros **300 ms** e só então aparece, com o pulso (classes `skeleton` e `esqueleto-atrasado` em `index.css`, só CSS). Nas telas rápidas os dados chegam antes e nada pisca; num carregamento lento (rede ruim, VPS longe), o esqueleto aparece normalmente. Um cartão em volta do `LoadingRows` também leva `esqueleto-atrasado`, para a moldura vazia não piscar. **Recarregar não volta ao esqueleto:** `useResource().reload()` com dados na tela busca de novo e troca quando chegar; só depois de um erro ele mostra o "carregando" outra vez. O pacote inicial tem cerca de 416 KB (131 KB gzip) e inclui os mocks, que saem quando o backend existir.

## 4. Preparação para PWA e offline (não implementado)
Decisões que **não atrapalham** uma evolução futura:
- fontes e logo locais (nenhum recurso externo em tempo de execução);
- telas carregadas sob demanda;
- acesso a dados isolado nos serviços, o que permite trocar por uma implementação com fila local sem mexer nas telas;
- `theme-color` e favicon já definidos.

**Não há** service worker, manifest, IndexedDB nem fila offline, conforme o escopo.

## 5. Scripts

| Comando | Faz |
|---------|-----|
| `npm run dev` | Servidor de desenvolvimento (Vite) |
| `npm run build` | `tsc -b` + build de produção em `dist/` |
| `npm run preview` | Serve o `dist/` |
| `npm run typecheck` | Só TypeScript |
| `npm run lint` | ESLint |
| `npm run test` | Vitest (regras puras) |
| `npm run check` | typecheck + lint + test + build |
| `npm run test:e2e` | Playwright: gera o build, sobe o `vite preview` na porta 4173 e roda `e2e/` (projetos `desktop` e `pixel7`). Na primeira vez numa máquina nova: `npx playwright install chromium` |

### 5.1 Testes de ponta a ponta (`frontend/e2e`)

| Arquivo | O que cobre |
|---------|-------------|
| `acesso.spec.ts` | Entrar pelo teclado, manter a sessão ao recarregar, trocar de pessoa; erro do código `0000` |
| `pedidos.spec.ts` | Recusar com motivo e ver no histórico; Novo pedido (mesas ocupadas, delivery); itens na mesa 7; pedido pelo cardápio do cliente |
| `caixa.spec.ts` | Troco e despesa com valores sugeridos, conferência, fechamento, histórico e próximo turno |
| `compras-financeiro.spec.ts` | Nota fiscal com item novo e 2 parcelas no Financeiro; compra paga na hora no Caixa; abas e formulários do Financeiro |
| `entregas.spec.ts` | Enviar com o motoboy; entregador marca a entrega e vê os acertos (no celular) |
| `gestao.spec.ts` | Produtos, Promoções, Clientes, Funcionários, Permissões, Relatórios, Histórico e Configurações |
| `responsivo.spec.ts` | 30 rotas × 1440/1024/768/390 px: título `h1` e nenhuma rolagem horizontal |
| `toque.spec.ts` | 10 telas no Pixel 7 emulado (`pointer: coarse`): botões, abas, rádios e links `.tap` com pelo menos 44 px |

Todos os testes falham se houver erro de console ou exceção na página (`e2e/fixtures.ts`).

## 6. Implantação futura (VPS Hostinger, Docker Compose)
O `dist/` é estático: pode ser servido por um contêiner Nginx ou pelo próprio backend Node. As rotas são do lado do cliente, então o servidor precisa devolver `index.html` para caminhos desconhecidos (`try_files $uri /index.html`). **Nada disso foi configurado nesta etapa.**
