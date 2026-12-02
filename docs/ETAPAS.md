# Etapas do desenvolvimento — Dois Corações

Plano aprovado pelo proprietário em 02/12/2026. As etapas seguem a ordem em que uma depende da outra. Uma etapa só fica **concluída** quando dá para testar o resultado na tela, não só no backend. A situação é atualizada a cada entrega; as regras continuam no `docs/DOCUMENTO_MESTRE.md`.

**Onde estamos:** etapas 1 a 7 concluídas; a próxima é a 8 (entregas e acerto do entregador). Pelo esforço, perto de 25% do total: a etapa 9 (financeiro) ainda concentra muitas regras.

| # | Etapa | Conteúdo | Situação |
|---|-------|----------|----------|
| 1 | Regras de negócio | Documento Mestre, decisões e pendências | ✅ Concluída (faltam só dados do proprietário, seção 8) |
| 2 | Protótipo do frontend | Todas as telas do design, com testes | ✅ Concluída (comportamentos a corrigir na seção 9 do Mestre) |
| 3 | Fundação do backend | Docker Compose, PostgreSQL, migrações, auditoria | ✅ Concluída |
| 4 | Acesso e equipe | Pessoas, permissões individuais, PIN, sessão; telas de entrada e de permissões ligadas à API; menu pelas permissões | ✅ Concluída (falta você conferir no navegador com a API) |
| 5 | Catálogo | Produto único, variações, meio a meio, bordas e adicionais, promoções, disponibilidade | ✅ Concluída (falta você conferir com a API e confirmar a PRC-003) |
| 6 | Pedidos e comandas | Salão, balcão, retirada e delivery, número do pedido, cozinha, mesas, tempo real entre aparelhos | ✅ Concluída (falta você conferir com a API) |
| 7 | Pagamentos e caixa do turno | Pagamento misto e parcial, taxa de serviço e gorjeta, sangria, fechamento | ✅ Concluída (falta você conferir com a API e confirmar a PAG-001) |
| 8 | Entregas e acerto do entregador | Despacho, dinheiro e Pix com o entregador, remuneração, acerto parcial | ⬜ |
| 9 | Financeiro | Contas a pagar e a receber, fiado, contas financeiras, recebíveis da maquininha, adiantamentos | ⬜ |
| 10 | Compras, fornecedores e estoque | Compra com nota (XML), recebimento, contagem, alertas | ⬜ |
| 11 | Cardápio do cliente e integrações | Cardápio público, taxa de entrega pelo Google, WhatsApp, impressão na Celark | ⬜ |
| 12 | Painel e relatórios | Indicadores da FIN-058, relatórios gerenciais | ⬜ |
| 13 | Homologação | VPS, domínio, HTTPS, backup no Google Drive, teste nos aparelhos do restaurante | ⬜ |
| 14 | Virada | Cadastros, 3 a 7 dias em paralelo, produção | ⬜ |

Partes do sistema podem ir para a homologação antes do fim: com as etapas 5 a 7 já dá para testar o salão no restaurante.

## Registro das entregas

| Data | Etapa | Entrega |
|------|-------|---------|
| 01/12/2026 | 1 | Documento Mestre v1.0 e v1.1 |
| 02/12/2026 | 1 | Documento Mestre v1.2 e v1.3 |
| 02/12/2026 | 3 | Fundação do backend (`cdc202d`) |
| 02/12/2026 | 4 | Pessoas e permissões no backend (`622fd36`); acesso por PIN (`f7f7b79`); tela de entrada ligada à API |
| 02/12/2026 | 4 | Tela "Usuários e permissões" por pessoa e ligada à API: cadastrar com código provisório, perfil, cargo, tela inicial, permissões, desativar, reativar e gerar código novo (`958e925`) |
| 02/12/2026 | 4 | Menu, abas e rotas seguem as permissões da pessoa (C-09, D-05); sessão relida ao voltar ao aparelho (`33762ab`) |
| 02/12/2026 | 5 | Catálogo no backend: modelo, cálculo de preço único (PRC-001 a 003, C-Q13), rotas, permissões, auditoria e dados de exemplo (`0d2db21`) |
| 02/12/2026 | 5 | Telas de Produtos (preço por tamanho, produto novo) e Promoções (preço fixo ou %, datas, horário, canais) ligadas à API (`166f48c`) |
| 02/12/2026 | 6a | Pedidos no backend (número sem buraco, comanda por mesa, etapas, recusa, desconto, entregador) e Quadro, Novo pedido, Mesas, Cozinha e Histórico ligados à API, relendo a cada 5 s (`f254838`) |
| 02/12/2026 | 6b | Montar pizza no Novo pedido (meio a meio, borda, adicionais, desconto), cancelar item e pedido, mudar de mesa, avisos ao vivo (SSE), data e hora reais, histórico com cancelados (`a51f58e`) |
| 02/12/2026 | 7a | Caixa do turno no backend e na tela: fundo contado na abertura, troco, sangria, despesa com aviso de limite, desfazer por reversão, lançamento posterior, fechamento com sangria opcional e diferença justificada (`99548d1`) |
| 02/12/2026 | 7b | Receber pagamento ligado à API: vários meios na mesma conta, parcial com distribuição proporcional (FIN-064), gorjeta, troco, destino do dinheiro (só o dinheiro no caixa entra na gaveta), proteção contra pagamento repetido, desfazer por reversão, remover a taxa de serviço, fechar a conta da mesa, devolução pendente até confirmar, lançamento posterior com horário real; caixa mostra o recebido fora da gaveta |

## Pendências deixadas pelas etapas

| Etapa | Pendência | Vai para |
|-------|-----------|----------|
| 5 | Esconder o produto fora do turno de venda (almoço, noite): depende dos horários da seção 6 do Mestre | Etapa 11, ou antes, quando os horários forem configurados |
| 5 | Cadastrar bordas, adicionais, categorias e tamanhos pela tela (hoje só pela API ou pelo comando de exemplo) | Etapa 6, junto com o Novo pedido, que é onde eles são escolhidos |
| 5 | "Onde aparece" da promoção (banner, etiqueta ou aviso ao abrir o cardápio) saiu da tela: não há regra nem lugar para guardar | Etapa 11 (cardápio do cliente) |
| 5 | ~~Novo pedido e Mesas usam a lista antiga~~ — com a API, leem o catálogo único por um adaptador (uma linha por pizza e tamanho). O cardápio do cliente continua na lista antiga | Etapa 11 |
| 6b | Na tela: transferir só um item para outra mesa e acrescentar itens em pedido de balcão ou delivery já enviado (o backend já faz os dois) | Quando a equipe pedir, ou na etapa 7 |
| 6b | Desconto em bebidas e itens de preço único (hoje só no Montar pizza; o backend já aceita) | Quando a equipe pedir, ou na etapa 12 |
| 6a | Cliente do delivery é digitado a cada pedido; o cadastro de clientes vem depois | Etapa 11 |
| 7a | Despesa paga no caixa ainda não aparece no Financeiro | Etapa 9 |
| 7a | ~~Lançamento posterior (FIN-067) existe no backend; falta o campo de horário real na tela~~ — feito no Receber pagamento; nos movimentos do caixa ainda falta o campo | Quando a equipe pedir |
| 7b | Dinheiro e Pix com o entregador só ficam registrados no pagamento; a pendência dele e o acerto vêm com as entregas | Etapa 8 |
| 7b | Dividir a conta por itens e editar a distribuição entre produtos, serviço e entrega na tela (o backend já aceita a distribuição editada) | Quando a equipe pedir |
| 7b | Tirar a taxa de serviço depois de paga deixa o serviço pago a mais e os produtos a menos na conta, sem ajuste entre eles; o repasse de serviço e gorjeta usa isso | Etapa 9 |
| 7b | Fiado e conversão do saldo da mesa em conta a receber (FIN-004, FIN-005) | Etapa 9 |
| 7b | Pedido cancelado já pago mostra "a devolver" na tela de pagamento, mas o cancelamento não leva até lá | Etapa 8, junto com os ajustes do Quadro |
