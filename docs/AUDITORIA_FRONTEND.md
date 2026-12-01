# Auditoria do frontend — Dois Corações

Data: 01/12/2026 · Base: commit da branch `claude/modest-wright-q77gkr` · Escopo: `frontend/`

Este documento inventaria **todas** as telas convertidas do Claude Design, os problemas encontrados e as divergências entre telas do próprio design. Ele descreve o código como está, não como deveria ficar.

> **Leitura rápida.** As 29 telas de sistema e as 4 de referência do design foram convertidas. Todas abrem, sem erro de console e sem rolagem horizontal em 1440, 1024, 768 e 390 px. **Nenhum dado é real.** Tudo o que "salva" vive na memória da aba e se perde ao recarregar. Não existe autenticação, autorização, backend nem integração.

---

## 1. Inventário de páginas

Legenda de responsividade: **D** desktop ≥ 1280 · **T** tablet 768–1279 · **C** celular < 768.

| # | Tela | Rota | Artboards de origem | Finalidade | Responsivo |
|---|------|------|---------------------|-----------|------------|
| 1 | Acesso ao sistema | `/entrar` | Login | Escolher pessoa e digitar código | C nativo; D/T em cartão centralizado |
| 2 | Painel dos proprietários | `/inicio` | Main, PainelTablet, PainelMobile | Vendas, operação agora, financeiro | D/T = desktop; C = mobile |
| 3 | Pedidos (quadro) | `/pedidos` | PedidosQuadro, PedidosTablet | Etapas do pedido em colunas | colunas se reorganizam (auto-fit) |
| 4 | Novo pedido | `/pedidos/novo` | NovoPedido | Mesa, balcão ou delivery; comanda | D/T lado a lado; C empilhado |
| 5 | Histórico de pedidos | `/pedidos/historico` | HistoricoPedidos | Pedidos encerrados do dia + detalhe | tabela com rolagem; detalhe abaixo no C |
| 6 | Receber pagamento | `/pedidos/:id/pagamento` | ReceberPagamento | Pagamento dividido, troco | dois blocos empilham no C |
| 7 | Mesas (garçom) | `/mesas` | GarcomMobile (mesas) | Mapa de mesas | 3→4→6 colunas |
| 8 | Mesa aberta | `/mesas/:n` | GarcomMobile (mesa, adicionar) | Itens, adicionar, pedir conta | coluna até 720 px |
| 9 | Tela da cozinha | `/cozinha` | Cozinha | Pedidos em preparo, botão "Pronto" | tela cheia, 1→2→3→4 colunas |
| 10 | Caixa do turno | `/caixa` | Caixa, CaixaMobile | Abrir, movimentar, conferir, fechar | D/T = desktop; C = mobile |
| 11 | Entregas | `/entregas` | Entregas | Despacho, devolução, acerto | blocos empilham; tabela rola |
| 12 | Minhas entregas | `/entregador` | EntregadorMobile | Entregador marca entrega | coluna até 640 px |
| 13 | Meu acerto | `/entregador/acerto` | EntregadorMobile (acerto) | Taxas e dinheiro com o entregador | coluna até 640 px |
| 14 | Financeiro | `/financeiro` | Financeiro | Contas a pagar/receber, despesas, bancos | abas roláveis; tabela rola |
| 15 | Contas a pagar (lista) | `/financeiro/contas` | ContasMobile | Contas da semana por data | coluna até 720 px |
| 16 | Compras e fornecedores | `/compras` | Fornecedores | Fornecedores, compra paga na hora | lista + detalhe empilham |
| 17 | Receber nota fiscal | `/compras/nota-fiscal` | CompraXML | Conferir itens, gerar contas | tabela rola no C |
| 18 | Estoque | `/estoque` | EstoqueDesktop, EstoqueMobile | Itens, mínimo, movimentações | D/T = tabela; C = lista |
| 19 | Contagem de item | `/estoque/:id` | EstoqueMobile (item) | Contagem rápida, disponibilidade | coluna até 640 px |
| 20 | Funcionários | `/funcionarios` | Funcionarios | Vales, consumos, acerto | lista + detalhe empilham |
| 21 | Cardápio do cliente | `/cardapio` (pública) | CardapioCliente | Pedido pelo cliente | C nativo; D/T em coluna centralizada |
| 22 | Produtos e cardápio | `/produtos` | ProdutosAdmin | Disponibilidade, edição | tabela rola; painel abaixo no C |
| 23 | Promoções | `/promocoes` | Promocoes | Campanhas + nova com prévia | blocos empilham |
| 24 | Clientes | `/clientes` | Clientes | Ficha, restrição, histórico | lista + ficha empilham |
| 25 | Usuários e permissões | `/permissoes` | Permissoes | Pessoas, permissões por perfil | blocos empilham |
| 26 | Relatórios | `/relatorios` | Relatorios | Semana/mês, CSV | tabela rola |
| 27 | Configurações | `/configuracoes` | Configuracoes | Restaurante, horários, entrega, caixa, impressão, cardápio | abas viram faixa rolável no C |
| 28 | Design system | `/design-system` | DirecaoVisual, Componentes, Arquitetura | Referência viva | grades empilham |
| 29 | Cadastros (painel lateral) | dentro de Financeiro, Funcionários, Clientes | Formularios | Despesa, conta, funcionário, cliente | lateral no D/T; tela cheia no C |
| 30 | Página não encontrada | `*` | — (criada) | Rota inválida | — |
| 31 | Sem acesso ao módulo | qualquer rota fora do perfil | — (criada) | Perfil sem permissão | — |

**Shell responsivo** (todas as rotas internas, exceto Cozinha):
- **≥ 1280 px:** menu lateral de 256 px (artboard desktop).
- **768–1279 px:** trilho de ícones de 76 px (artboard tablet).
- **< 768 px:** cabeçalho com logo nas telas principais e barra inferior por perfil, com "Mais" abrindo o menu completo.

---

## 2. Achados (problemas e riscos)

Severidade: **Alta** bloqueia uso real · **Média** afeta confiança, consistência ou manutenção · **Baixa** cosmético ou melhoria.

| ID | Severidade | Achado | Evidência | Recomendação |
|----|-----------|--------|-----------|--------------|
| A-01 | **Alta** | Não há autenticação. O "código de 4 números" aceita qualquer valor, exceto `0000`. | `services/mock/auth.ts`. A tela avisa: "Demonstração: qualquer código entra, exceto 0000." | Backend com hash do PIN, limite de tentativas, sessão assinada e expiração. |
| A-02 | **Alta** | Permissões só escondem itens do menu. Não há autorização. | `app/guards.tsx`, `domain/access.ts` | O backend deve validar cada operação. O frontend mantém só a organização visual. |
| A-03 | **Alta** | Nenhum dado persiste. Recarregar a página restaura os dados do design. | `services/mock/*.ts` (memória) e estado local nas telas | Implementar API + PostgreSQL (ver PENDÊNCIAS). |
| A-04 | ~~Média~~ **Resolvido** | Várias telas liam os mocks direto, sem contrato de serviço: Produtos, Promoções, Clientes, Funcionários, Fornecedores, Permissões, Relatórios, Configurações e o histórico do dia. | Branch `contratos-servicos`: 8 contratos novos em `services/contracts` e `history()` com o total do dia | Ver A-13 para o que ainda lê os mocks direto. |
| A-05 | Média | Estoques simulados independentes: despachar em **Entregas** não altera o **Quadro de pedidos**, e vice-versa. O mesmo vale para Estoque × Compra XML. | `services/mock/entregas.ts` × `services/mock/pedidos.ts` | Unificar no backend (entrega = estado do pedido). |
| A-06 | Média | Datas e horários são fixos no sábado 28/11/2026, 20h40. Nada usa o relógio real. | `mocks/*.ts` | Trocar por datas vindas da API e formatação com `Intl.DateTimeFormat`. |
| A-07 | Média | Leitura de XML da NF-e, código de barras, impressão térmica, mapa, telefone, QR code e cálculo de taxa por rota estão **simulados** ou pendentes. | Avisos nas telas ("Protótipo: …") e `usePending` | Definir as integrações no Documento Mestre. |
| A-08 | Média | O total "Contas a pagar até 02/12" do painel segue o design (R$ 9.878,55) e **exclui** a conta vencida (R$ 640,00), embora ela apareça na lista. | `domain/painel.ts` (`totalContas`) com teste | Decidir a regra (ver D-01). |
| A-09 | Baixa | Pacote inicial de 412 KB (130 KB gzip), por causa de React, Router e mocks. As telas já são carregadas sob demanda. Os mocks dos contratos novos (A-04) passaram do pacote de cada tela para o inicial (+15 KB). | `npm run build` | Com o backend, os mocks saem do pacote. Avaliar `manualChunks` depois. |
| A-10 | Baixa | Ordenar produtos arrastando aparece desenhado, mas não funciona. | `ProdutosPage.tsx` (ícone com dica) | Implementar com alternativa por teclado e toque. |
| A-11 | Baixa | Nenhum teste de componente ou de ponta a ponta no repositório. Só regras puras (Vitest). Os fluxos foram verificados com scripts Playwright fora do repositório. | `src/**/*.test.ts` | Adicionar Playwright Test ao projeto, se aprovado (nova dependência). |
| A-12 | Baixa | Os dados do restaurante (CNPJ, endereço, URL do cardápio) são marcadores do próprio design. | `[CNPJ DO RESTAURANTE]` e similares | Preencher com os dados reais. |
| A-13 | Média | Telas fora da lista do A-04 ainda leem os mocks direto: catálogo e mesas (Novo pedido, Mesas), motivos de recusa (Pedidos), entregadores e acertos (Entregas, Entregador), histórico e listas do caixa (Caixa), contas a receber, despesas e movimentos (Financeiro), categorias e fornecedores dos formulários financeiros, nota de exemplo (Compra XML) e cardápio do cliente. | `grep -rn "@/mocks" src/features` | Criar os contratos restantes antes de integrar o backend. |

Nenhum erro de TypeScript ou de lint, e nenhuma exceção em tempo de execução, foi encontrado na varredura final (ver RELATORIO_CONVERSAO).

---

## 3. Divergências entre telas do design

O frontend **não decide regra de negócio**. Quando as telas discordam, segui a tela mais específica e registrei a divergência aqui. Cada item precisa de confirmação no Documento Mestre.

| ID | Divergência | O que o código faz hoje |
|----|-------------|-------------------------|
| D-01 | O painel soma "Contas a pagar até 02/12" sem a vencida (R$ 9.878,55). O Financeiro inclui a vencida nos pendentes. | Painel igual ao design; Financeiro igual ao design. |
| D-02 | Pizza G calabresa custa R$ 64,90 (Novo pedido, Produtos, Garçom) e R$ 54,90 no cardápio do cliente (promoção). Não está definido se a promoção vale para salão e balcão. | Promoção só no cardápio do cliente. |
| D-03 | Barra inferior do atendente: a Arquitetura lista "Pedidos, Novo, Mesas, Cardápio, Mais"; a tela do Garçom usa "Mesas, Pedidos, Novo, Mais". | Segue a tela do Garçom. Cardápio fica no "Mais". |
| D-04 | Entregador: a Arquitetura lista "Minhas entregas, Acerto, Perfil"; a tela tem 2 abas. | 2 abas. O perfil abre pelo avatar. |
| D-05 | Permissões mostra o perfil "Cozinha" (Aparecida), que não existe na matriz da Arquitetura. | A tela de cozinha usa o perfil de quem estiver logado (proprietário, gerente, caixa ou atendente). |
| D-06 | Configurações não aparece na matriz de acesso. | Assumido: só proprietários. |
| D-07 | Gerente tem Financeiro "parcial" na matriz, mas em Permissões "Ver financeiro e relatórios" está desligado para gerente. | Menu segue a matriz (gerente vê Financeiro). A tela de Permissões mostra o padrão do design. |
| D-08 | A Cozinha mostra o pedido #1053 (Mesa 5) em preparo; o Quadro não o tem. | Segue o Quadro. O #1053 aparece ao criar um pedido. |
| D-09 | O painel "muda por perfil" (Arquitetura), mas só o painel dos proprietários foi desenhado. | Caixa vai para Caixa do turno; atendente para Mesas; entregador para Minhas entregas. |
| D-10 | Mesas 5 e 9 têm total no mapa, mas o pedido não aparece no quadro. | Tocar nelas avisa que o design não detalha os itens. |
| D-11 | O cadastro de funcionário diz "o sistema cria um código de 4 números". | Não cria código: seria falsa segurança. |
| D-12 | O cardápio do cliente confirma sempre o "Pedido #1051". | Gera o próximo número do quadro simulado. |
| D-13 | Integração com WhatsApp (módulo 15 da lista): nenhuma tela no design. Só aparece "Celular, WhatsApp" como rótulo de telefone. | Nada implementado. |

---

## 4. Acessibilidade, toque e compatibilidade

- **Rolagem horizontal:** 30 rotas × 4 larguras, nenhuma página rola na horizontal. Tabelas largas rolam dentro do próprio cartão.
- **Alvos de toque:** em telas de toque (`pointer: coarse`), botões, abas, rádios e links marcados com `.tap` têm no mínimo 44 px. Os interruptores ganham área invisível de 44 px. Medido no Pixel 7 (emulado): nenhum alvo abaixo de 44 px. Com mouse, ficam as medidas do design (filtros de 40 px).
- **Modais:** altura máxima de 92 % da tela, conteúdo rola por dentro; no celular abrem como folha inferior. Fecham com Esc, o foco fica preso dentro e volta ao elemento de origem.
- **Situações:** sempre cor + texto (e ícone nos avisos), como pede o design.
- **Semântica:** `button` e `a` reais, `role="switch"`, `role="tab"`, `aria-pressed`, `aria-current`, `aria-live` nas mensagens rápidas, rótulos em botões só com ícone.
- **Navegadores:** testado só em Chromium (Playwright). Firefox, Safari/iOS e WebView Android **não** foram testados.
- **Dispositivos reais:** nenhum. Windows touch e tablets Android foram emulados por viewport, não testados em hardware.

---

## 5. Recomendações

1. Confirmar as divergências **D-01 a D-13** no Documento Mestre antes de modelar o banco.
2. Criar os contratos que faltam (A-13; o A-04 já foi feito) e só então começar a API.
3. Implementar autenticação e autorização **no backend** antes de qualquer uso com dados reais (A-01, A-02).
4. Testar em um tablet Android e num computador touch com Windows reais antes da implantação.
