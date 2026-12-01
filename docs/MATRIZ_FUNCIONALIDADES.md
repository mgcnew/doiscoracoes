# Matriz de funcionalidades — Dois Corações (frontend)

Classificação (conforme o pedido):

| Sigla | Estado | Significado |
|-------|--------|-------------|
| **FF** | Funcional no frontend | Executa e foi validado localmente, sem depender de dado externo (ex.: filtro, cálculo, navegação, validação). |
| **SIM** | Simulada | Funciona na tela, mas grava só na memória (some ao recarregar) ou usa dado fictício. |
| **PB** | Pendente de backend | Depende de API, banco, autenticação ou integração. Na tela, avisa "ainda não disponível no protótipo" em vez de fingir sucesso. |
| **INC** | Incompleta | Comportamento parcial. |
| **NI** | Não implementada | Elemento visual sem comportamento. |

Nenhuma ação mostra mensagem de sucesso sem ter mudado o estado da tela. As ações sem fluxo mostram o aviso de pendência.

Desde a revisão 3 da auditoria, todas as telas obtêm e alteram dados por `services/` (contratos tipados). "SIM" quer dizer que a implementação usada é a simulada em memória. As operações que mexem em mais de um módulo, e o que o backend precisará fazer em cada uma, estão em ARQUITETURA 3.4.1.

---

## 0. Transversal (shell)

| Elemento | Estado | Observação |
|----------|--------|-----------|
| Menu lateral, trilho de ícones e barra inferior por perfil | FF | Os itens seguem a matriz da Arquitetura (`domain/access.ts`). |
| "Mais" (menu completo no celular) | FF | |
| Cartão do perfil → "Trocar de pessoa" | SIM | Sessão de demonstração por `services.auth` (o mock guarda a pessoa no `sessionStorage`). |
| Sino de avisos | SIM | Abre os 4 alertas do painel. Não há notificações reais. |
| Bloqueio de módulo fora do perfil | FF (visual) / PB (segurança) | Só esconde. Não protege dado. |
| Mensagem rápida com "Desfazer" (5 s) | FF | |
| Estados carregando, erro e vazio | FF | Componentes do design, usados nas telas com serviço. |
| Contadores do menu (Pedidos 10) | SIM | Valor fixo do design. |

## 1. Acesso (`/entrar`)

| Elemento | Estado | Observação |
|----------|--------|-----------|
| Lista "Quem está entrando?" | SIM | 8 pessoas fictícias. |
| Teclado numérico, apagar, pontos do código | FF | |
| Verificação do código | SIM | Qualquer código, exceto `0000`. **Não é segurança.** |
| "Não sou…", "Trocar de pessoa", "Continuar" | FF | Leva à tela inicial do perfil. |
| "Esqueceu o código?" | NI | Só texto, como no design. |
| Link "Abrir o cardápio do cliente" | FF | Acréscimo para navegar no protótipo. |

## 2. Painel (`/inicio`)

| Elemento | Estado | Observação |
|----------|--------|-----------|
| Período Hoje, Ontem, Semana passada, Mês | FF | Troca todos os blocos. Dados SIM. |
| "Outras datas" / "Datas" | PB | |
| Faturamento, ticket médio, turnos, gráfico, recebimentos, canais | SIM | Cálculos FF em `domain/painel.ts`, com testes. |
| Situação agora, pipeline, pedidos em andamento | SIM | |
| Links "Ver todos os pedidos", "Entregas e acertos", "Abrir financeiro", alertas | FF | |
| Copiar linha digitável | PB | Não há linha digitável cadastrada nos dados do design. |
| Projeção e "Atualizar saldo informado" | SIM | Diálogo valida e atualiza a projeção (estimativa). |
| Resultado gerencial | SIM | Faturamento menos despesas. |

## 3. Pedidos

| Tela / elemento | Estado | Observação |
|-----------------|--------|-----------|
| **Quadro** filtros por tipo (com contagem) | FF | |
| Busca por número, cliente ou mesa | FF | |
| Avançar etapa (confirmar, pronto, enviar com Diego, servido, retirado) + Desfazer | SIM | Estoque de pedidos compartilhado com Cozinha, Mesas e Histórico. |
| Recusar com motivo (diálogo) | SIM | Vai para o histórico como recusado. |
| Links Cozinha, Histórico, Novo pedido, "Receber pagamento" (mesas) | FF | |
| **Novo pedido**: tipo, mesa, chamar por, cliente delivery | FF / SIM | Cliente do delivery é fixo (Luciana). |
| Busca e categorias de produto, indisponíveis bloqueados | FF | |
| Comanda: quantidade, remover, observação, totais, taxa | FF | |
| "Imprimir comanda na cozinha" | PB | Marcador guardado no pedido; impressão não existe. |
| "Enviar para preparo" | SIM | Cria o pedido #1053+ em "Em preparo". |
| "Trocar" cliente | INC | Leva à tela de Clientes, sem seleção de volta. |
| **Histórico**: filtros, busca, seleção, detalhe, linha do tempo | FF | Dados SIM + pedidos encerrados na sessão. |
| Data "Hoje, 28/11" / "Reimprimir comanda" | PB | |
| **Receber pagamento**: formas, valor, troco, dividir, registrar e remover pagamento, concluir | FF / SIM | Regras em `domain/pagamento.ts` (testes). Conclui o pedido no estoque simulado. Pagamento em dinheiro não entra no Caixa (PB, ARQUITETURA 3.4.1). |
| "Imprimir cupom" | PB | |

## 4. Mesas (garçom)

| Elemento | Estado | Observação |
|----------|--------|-----------|
| Mapa de mesas e legenda | SIM | |
| Mesa com pedido → detalhe; mesa livre → novo pedido com a mesa já escolhida | FF | |
| Mesas 2, 5 e 9 sem itens detalhados | INC | O design não traz os itens (D-10). |
| Adicionar itens, remover item novo, enviar à cozinha | SIM | Atualiza o pedido e o total. |
| "Mesa pediu a conta" | FF | Abre Receber pagamento. |

## 5. Cozinha (`/cozinha`)

| Elemento | Estado | Observação |
|----------|--------|-----------|
| Cartões dos pedidos em preparo, atraso ≥ 12 min destacado | SIM | |
| "Pronto" + Desfazer | SIM | Passa o pedido para "Pronto" no quadro. |
| Relógio "20h40" | SIM | Fixo. |
| Atualização em tempo real entre aparelhos | PB | Hoje só na mesma aba. |

## 6. Caixa do turno (`/caixa`)

| Elemento | Estado | Observação |
|----------|--------|-----------|
| Etapas Abrir, Movimentar, Conferir, Fechado | FF | |
| Abrir com conferência do fundo fixo (aviso se diferente) | SIM | |
| Adicionar troco, sangria, pagar despesa (diálogos com validação) + Desfazer | SIM | Atualizam o "esperado na gaveta". |
| Conferência: diferença, motivo, justificativa, ciência, bloqueio do fechamento | FF | Regras em `domain/caixa.ts` (testes). |
| Fechar caixa / Abrir próximo turno | SIM | |
| Despesa do caixa "enviada ao financeiro" | PB | Fica só no caixa (aviso no diálogo). |
| Histórico de fechamentos | SIM | |
| "Imprimir resumo" | PB | |

## 7. Entregas e entregador

| Elemento | Estado | Observação |
|----------|--------|-----------|
| Resumo (prontos, na rua, dinheiro a devolver, taxas) | FF | Calculado (`domain/entregas.ts`, testes). |
| Escolher motoboy (folga bloqueada) e enviar | SIM | Estoque próprio (A-05: não altera o quadro). |
| Marcar como entregue (painel e celular do entregador) | SIM | As duas telas compartilham o mesmo estoque. |
| Receber dinheiro do motoboy | SIM | Lança "Dinheiro devolvido" no Caixa do turno. |
| Acerto com motoboy (bloqueado até devolver tudo; caixa ou Pix) | SIM | Pelo caixa, lança uma saída no caixa. |
| Mapa / Ligar (entregador) | PB | |
| "Histórico de entregas e pagamentos" | PB | |

## 8. Financeiro

| Elemento | Estado | Observação |
|----------|--------|-----------|
| Abas (pagar, receber, despesas, bancos) | FF | |
| Resumos e filtros de contas | FF | `domain/financeiro.ts` (testes). |
| Marcar como paga (valor, data, conta) + Desfazer | SIM | |
| Copiar linha digitável | SIM | Copia se a conta tiver linha (cadastrada em "Nova conta"); senão avisa. |
| Registrar despesa (painel lateral, validação) | SIM | "Não paga" vira conta a pagar. |
| Nova conta a pagar (parcelas, repetir, aviso de duplicidade) | SIM | "Repetir todo mês" só fica registrado. |
| Comprovante (foto ou arquivo) | PB | |
| Contas a receber, despesas do mês | SIM | Leitura. |
| Saldos informados + "Informar saldo de hoje" + aviso de desatualizado | SIM | Sempre como estimativa. |
| "Registrar movimento" (transferência ou retirada) | PB | |
| **Contas a pagar no celular**: grupos, folha, pagar, copiar | SIM | Mesmo estoque do Financeiro. |

## 9. Compras, fornecedores e estoque

| Elemento | Estado | Observação |
|----------|--------|-----------|
| Fornecedores: lista, ficha, compras | SIM | |
| Compra paga na hora (validação; caixa ou conta) | SIM | Pelo caixa → saída no caixa; Pix/cartão → despesa paga. |
| Cadastrar fornecedor | PB | Sem formulário no design. |
| Nota fiscal: importar XML | SIM | Escolhe o arquivo, mas usa a NF-e 4907 de exemplo. |
| Conferir itens (quantidade recebida, criar item novo, faltas) | FF | `domain/compras.ts` (testes). Bloqueia com item novo pendente. |
| Parcelas → contas a pagar ao confirmar | SIM | `compras.confirmarCompra` cria as contas no Financeiro. |
| Entrada no estoque ao confirmar | PB | Mostra as unidades; não altera o Estoque. |
| Estoque: filtros, mínimo, movimentações | FF / SIM | |
| Contagem (± por unidade, kg com 3 casas, ajuste) + salvar | SIM | Registra a movimentação. |
| Disponível no cardápio (por item) | SIM | Não se liga a Produtos (estoques separados). |
| Ler código de barras | SIM | Abre sempre a Coca-Cola 2 L (aviso). |
| "Registrar entrada" / "Ajustar quantidade" | FF | Navegam para Compras e para a contagem. |
| Baixa automática pelas vendas | PB | |

## 10. Funcionários

| Elemento | Estado | Observação |
|----------|--------|-----------|
| Lista com saldo, ficha, cartões, histórico por mês | SIM | `domain/funcionarios.ts` (testes). |
| Registrar vale ou consumo (diálogo) | SIM | O design não desenha esses diálogos; criados com os componentes. |
| Fazer acerto (desconto limitado ao saldo) | SIM | |
| Cadastrar funcionário (painel lateral) | SIM | **Não** gera código de acesso (D-11). |

## 11. Cardápio do cliente (`/cardapio`)

| Elemento | Estado | Observação |
|----------|--------|-----------|
| Nome, banner da promoção, categorias, indisponível e fora de horário | FF | |
| Carrinho, quantidades, entrega ou retirada, endereço, pagamento, troco, totais | FF | |
| Validação do telefone | FF | |
| "Fazer pedido" | SIM | Entra no quadro como "Aguardando confirmação" (na mesma aba). Não cadastra o cliente (PB). |
| Acompanhamento do pedido | SIM | Ilustrativo (aviso). |
| "Usar outro endereço" | NI | Desabilitado com dica. |
| Ligar para o restaurante | FF | Link `tel:`. |

## 12. Produtos e promoções

| Elemento | Estado | Observação |
|----------|--------|-----------|
| Categorias, lista, disponível ou indisponível + Desfazer | SIM | |
| Editar nome, preço, horários, baixa automática (validação) | SIM | |
| Ver como o cliente vê | FF | Abre `/cardapio`. |
| Novo produto / Trocar foto | PB | |
| Arrastar para ordenar | NI | (A-10) |
| Promoções: ativar ou pausar | SIM | |
| Nova promoção (validação, prévia ao vivo, rascunho ou agendar) | SIM | Prévia FF. |
| Adicionar ou trocar produto da promoção | PB | |

## 13. Clientes

| Elemento | Estado | Observação |
|----------|--------|-----------|
| Busca por nome ou telefone, lista, ficha, preferências, histórico | FF / SIM | |
| Restrição completa só para proprietário e gerente; atendente vê a orientação | FF (visual) | Segurança real só no backend. |
| Cadastrar cliente (painel lateral) | SIM | Botão acrescentado no cabeçalho (o design só tem o formulário). |
| Editar | PB | |
| Novo pedido | FF | Abre o Novo pedido (sem levar o cliente). |

## 14. Usuários e permissões

| Elemento | Estado | Observação |
|----------|--------|-----------|
| Pessoas com acesso | SIM | |
| Perfil, interruptores, item travado (caixa do próprio turno), alterações não salvas | FF | |
| Salvar permissões | SIM | Não muda o menu real (que segue a matriz da Arquitetura). |
| Convidar usuário | PB | |

## 15. Relatórios

| Elemento | Estado | Observação |
|----------|--------|-----------|
| Semana passada / Novembro, cartões, tabela, recebimentos, mais vendidos | SIM | `domain/relatorios.ts` (testes). |
| Baixar planilha | FF | Gera CSV (`;`, UTF-8 com BOM) dos dados exibidos. |
| Baixar PDF | FF | Usa a impressão do navegador ("Salvar como PDF"). |

## 16. Configurações

| Elemento | Estado | Observação |
|----------|--------|-----------|
| Abas | FF | |
| Campos de restaurante, horários por dia, taxas de entrega, caixa | SIM | Editáveis e validados; "Salvar" guarda em `services.configuracoes` até recarregar a página. Não muda o resto do sistema. |
| Impressoras e "Imprimir teste" | PB | |
| Link do cardápio: copiar | FF | |
| QR code / baixar QR | PB | |
| "Confirmar pedidos do cardápio antes de preparar" | SIM | O cardápio sempre cria como "Aguardando". |

## 17. Integração com WhatsApp

| Elemento | Estado | Observação |
|----------|--------|-----------|
| Qualquer tela ou fluxo | NI | Não existe no design (D-13). |

---

## Resumo por módulo da lista do Documento Mestre

| # | Módulo | Telas | Situação geral |
|---|--------|-------|----------------|
| 1 | Dashboard | Painel | SIM (cálculos FF) |
| 2 | Pedidos salão, balcão e delivery | Quadro, Novo, Histórico, Pagamento, Mesas | SIM, fluxo completo na aba |
| 3 | Cardápio digital | Cardápio do cliente | SIM, fluxo completo na aba |
| 4 | Produtos, categorias, promoções | Produtos, Promoções | SIM; criação de produto PB |
| 5 | Produção | Cozinha | SIM |
| 6 | Caixa por turno | Caixa | SIM (regras FF) |
| 7 | Financeiro | Financeiro, Contas | SIM; comprovante e movimentos PB |
| 8 | Compras, fornecedores, estoque | Fornecedores, Nota fiscal, Estoque, Contagem | SIM; XML e baixa automática PB |
| 9 | Entregadores e entregas | Entregas, Entregador | SIM |
| 10 | Funcionários e consumo interno | Funcionários | SIM |
| 11 | Clientes | Clientes | SIM |
| 12 | Usuários e permissões | Acesso, Permissões | SIM; **segurança PB** |
| 13 | Relatórios | Relatórios | SIM; CSV e PDF FF |
| 14 | Configurações | Configurações | SIM; integrações PB |
| 15 | WhatsApp | — | NI |
