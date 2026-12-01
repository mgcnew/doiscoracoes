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
| Vitest | 5.1 | Testes das regras puras de `domain/` e `lib/`. |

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
- Para ler um serviço com `snapshot/subscribe`, as telas usam `useLive(services.<domínio>)` (`hooks/useLive.ts`). Serviços só de leitura (painel, relatórios, configurações, histórico) devolvem `Promise` e são lidos com `useResource`, que dá os estados carregando e erro.
- Fluxos que mexem em mais de um domínio ficam no serviço, não na tela. Exemplo: `fornecedores.registrarCompraNaHora` lança a saída no caixa ou a despesa no financeiro.
- **Não existem endpoints fictícios nem `fetch` falso.**

**Para integrar o backend:**
1. Criar `services/http/<dominio>.ts` implementando a mesma interface (usar `fetch` com base em `import.meta.env.VITE_API_URL`).
2. Trocar a implementação em `services/index.ts`.
3. Para os contratos com `snapshot/subscribe` (pedidos, caixa, entregas, financeiro, estoque), a implementação HTTP mantém um cache local e assina WebSocket ou SSE.
4. Telas que ainda leem `@/mocks` direto (ver AUDITORIA A-13) precisam ganhar contrato antes.

### 3.4 Estado
- Estado de tela: `useState` local.
- Estado compartilhado entre telas: os *stores* dos serviços simulados.
- Sessão: `SessionProvider` guarda só **qual pessoa** foi escolhida (`sessionStorage`, chave `dc.demo.userId`). Não é autenticação.
- Mensagens rápidas: `ToastProvider` (5 s, com "Desfazer").

Não foi adicionada biblioteca de estado: a complexidade atual não justifica.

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
Cada tela é carregada sob demanda (`app/lazyPage.tsx`), com o estado "carregando" do design enquanto baixa. O pacote inicial tem cerca de 412 KB (130 KB gzip) e inclui os mocks, que saem quando o backend existir.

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

## 6. Implantação futura (VPS Hostinger, Docker Compose)
O `dist/` é estático: pode ser servido por um contêiner Nginx ou pelo próprio backend Node. As rotas são do lado do cliente, então o servidor precisa devolver `index.html` para caminhos desconhecidos (`try_files $uri /index.html`). **Nada disso foi configurado nesta etapa.**
