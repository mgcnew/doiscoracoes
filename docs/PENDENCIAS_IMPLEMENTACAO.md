# Pendências de implementação — Dois Corações

Prioridades: **P0** indispensável antes de qualquer uso real · **P1** necessário para o sistema contratado · **P2** melhoria ou evolução.

## 1. Decisões que precisam da sua aprovação

Estas decisões mudam regra de negócio ou escopo. O frontend **não** as tomou sozinho.

| # | Decisão | Contexto | Situação atual no código |
|---|---------|----------|--------------------------|
| 1 | O total "Contas a pagar até…" do painel inclui a conta vencida? | D-01: o design mostra R$ 9.878,55 (sem a vencida) | Sem a vencida, como no design |
| 2 | A promoção do cardápio vale também para salão e balcão? | D-02: Pizza G calabresa a R$ 54,90 × R$ 64,90 | Só no cardápio do cliente |
| 3 | Barra inferior do atendente: com ou sem "Cardápio"? | D-03 | Mesas, Pedidos, Novo, Mais |
| 4 | Entregador tem aba "Perfil"? | D-04 | 2 abas; perfil pelo avatar |
| 5 | Existe o perfil "Cozinha"? Quais telas ele vê? | D-05 | Não existe; a cozinha usa o perfil logado |
| 6 | Quem acessa Configurações? | D-06 | Só proprietários |
| 7 | Gerente vê Financeiro e Relatórios? | D-07: a matriz diz parcial, Permissões diz desligado | Menu: vê (parcial) |
| 8 | Telas iniciais de caixa, atendente e entregador são as do design? | D-09 | Caixa → Caixa do turno; atendente → Mesas; entregador → Minhas entregas |
| 9 | Escopo e telas do WhatsApp | D-13: não há telas no design | Nada implementado |
| 10 | Como o funcionário recebe o código de acesso? | D-11 | Não gera código |
| 11 | Taxa de entrega: por faixa de km (Configurações) ou valor fixo por endereço (Clientes e cardápio)? | Telas mostram as duas formas | Exibe as duas; o cálculo não existe |
| 12 | ~~Autorizar Playwright Test como dependência de desenvolvimento~~ | **Aprovada.** | Instalado; 149 testes em `frontend/e2e` (ARQUITETURA 5.1) |
| 13 | ~~Autorizar o início do backend (Node.js + PostgreSQL)~~ | **Aprovada em 02/12/2026** (DEC-13) | Fundação em `backend/` (ARQUITETURA_BACKEND) |
| 14 | Qual é a lista única de produtos e preços? | D-15: catálogo do salão, Produtos e Cardápio do cliente diferem | Três contratos separados, cada um com os dados do seu artboard |
| 15 | O vale de funcionário sai do caixa do turno? | O design registra "Vale em dinheiro, retirado do caixa da noite", mas o vale não aparece no Caixa | Fica só em Funcionários |
| 16 | O pagamento em dinheiro de um pedido entra como venda no caixa do turno? | Hoje o Caixa mostra um total fixo de vendas em dinheiro | Não entra |

## 2. Pendências priorizadas

### P0 — Antes de qualquer uso com dados reais
1. **Autenticação real** (backend): PIN com hash, limite de tentativas, bloqueio, sessão assinada com expiração e troca de pessoa no mesmo aparelho. Substitui `services/mock/auth.ts`.
2. **Autorização no backend** por perfil e permissão (matriz da Arquitetura + interruptores da tela de Permissões). O frontend continua só escondendo.
3. **Persistência:** API + PostgreSQL para pedidos, caixa, financeiro, estoque, clientes, funcionários, produtos e promoções.
4. **Auditoria de operações sensíveis:** quem fechou caixa, recusou pedido, deu desconto, marcou conta paga (o design pede "fica registrado quem…").
5. **Transações nas operações que cruzam módulos** (ARQUITETURA 3.4.1): devolução e acerto de motoboy, compra paga na hora, confirmação de compra com nota, despesa não paga, pagamento de pedido em dinheiro. Nenhuma pode ficar pela metade.

### P1 — Necessário para o sistema contratado
6. ~~Criar os contratos de serviço da AUDITORIA A-04 e A-13~~ (feito na branch `contratos-servicos`, revisões 2 e 3 da auditoria).
7. Unificar entregas com pedidos (A-05): despachar, entregar e devolver dinheiro devem mudar o mesmo pedido.
8. Tempo real entre aparelhos (quadro, cozinha, garçom, cardápio): WebSocket ou SSE.
9. Leitura do XML da NF-e e entrada automática no estoque; baixa automática de bebidas a cada venda.
10. Impressão de comanda, cupom e resumo do caixa em impressora térmica (definir modelo e via: rede, USB ou serviço local).
11. Cálculo da taxa de entrega pela rota (serviço de mapas) e "Usar outro endereço" no cardápio.
12. Datas e horários reais (hoje tudo é fixo em 28/11, 20h40).
13. Seleção de cliente no Novo pedido (delivery) e "Editar cliente".
14. Cadastros sem formulário no design: novo produto, foto, fornecedor, convite de usuário, movimento bancário, categoria de despesa.
15. Comprovante de despesa (foto ou arquivo), com armazenamento no backend.
16. Ordenação dos produtos no cardápio (arrastar, com alternativa por teclado e toque).
17. QR code do cardápio e domínio definitivo.

### P2 — Melhorias e evolução
18. Testes de componente (os de ponta a ponta já estão em `frontend/e2e`). Rodar a suíte `e2e` também em Firefox e WebKit, se for útil.
19. Testes em dispositivos reais: tablet Android, celular Android, computador touch com Windows; navegadores Firefox e Edge; WebView Android.
20. PWA e operação offline (fora do escopo contratado): manifest, service worker, fila local.
21. Separar `manualChunks` do pacote inicial depois que os mocks saírem.
22. Linha digitável real dos boletos e integração bancária (se contratada).

## 3. Dependências entre itens

```
Documento Mestre (decisões 1–11)
        └─► Modelo de dados PostgreSQL
                └─► API Node.js (contratos = services/contracts)
                        ├─► P0 autenticação/autorização
                        ├─► P1 tempo real ──► cozinha, garçom, cardápio
                        └─► P1 integrações (XML, impressão, mapas)
```

## 4. Riscos

| Risco | Impacto | Mitigação |
|-------|---------|-----------|
| Usar o protótipo como se fosse sistema real | Alto: dados somem ao recarregar e não há segurança | Avisos na tela de acesso e no perfil; este documento |
| Regras divergentes entre telas (D-01 a D-13) | Médio: retrabalho no banco | Confirmar antes de modelar |
| Hardware de impressão não definido | Médio | Escolher a impressora cedo; testar com a térmica real |
| Uso intenso em touch e Android sem teste em hardware | Médio | Rodada de testes nos aparelhos do restaurante |
| Dinheiro em `number` | Baixo no frontend; alto se repetir no backend | Backend em centavos ou decimal |
