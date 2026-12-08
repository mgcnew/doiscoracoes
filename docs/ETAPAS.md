# Etapas do desenvolvimento — Dois Corações

Plano aprovado pelo proprietário em 02/12/2026. As etapas seguem a ordem em que uma depende da outra. Uma etapa só fica **concluída** quando dá para testar o resultado na tela, não só no backend. A situação é atualizada a cada entrega; as regras continuam no `docs/DOCUMENTO_MESTRE.md`.

**Onde estamos:** etapas 1 a 12 concluídas; a próxima é a 13 (homologação). Pelo esforço, perto de 85% do total: o sistema está completo para testar no restaurante; o Google e o WhatsApp ligam quando chegarem as chaves.

| # | Etapa | Conteúdo | Situação |
|---|-------|----------|----------|
| 1 | Regras de negócio | Documento Mestre, decisões e pendências | ✅ Concluída (faltam só dados do proprietário, seção 8) |
| 2 | Protótipo do frontend | Todas as telas do design, com testes | ✅ Concluída (comportamentos a corrigir na seção 9 do Mestre) |
| 3 | Fundação do backend | Docker Compose, PostgreSQL, migrações, auditoria | ✅ Concluída |
| 4 | Acesso e equipe | Pessoas, permissões individuais, PIN, sessão; telas de entrada e de permissões ligadas à API; menu pelas permissões | ✅ Concluída (falta você conferir no navegador com a API) |
| 5 | Catálogo | Produto único, variações, meio a meio, bordas e adicionais, promoções, disponibilidade | ✅ Concluída (falta você conferir com a API e confirmar a PRC-003) |
| 6 | Pedidos e comandas | Salão, balcão, retirada e delivery, número do pedido, cozinha, mesas, tempo real entre aparelhos | ✅ Concluída (falta você conferir com a API) |
| 7 | Pagamentos e caixa do turno | Pagamento misto e parcial, taxa de serviço e gorjeta, sangria, fechamento | ✅ Concluída (falta você conferir com a API e confirmar a PAG-001) |
| 8 | Entregas e acerto do entregador | Despacho, dinheiro e Pix com o entregador, remuneração, acerto parcial | ✅ Concluída (falta você conferir com a API e confirmar a ENT-001) |
| 9 | Financeiro | Contas a pagar e a receber, fiado, contas financeiras, recebíveis da maquininha, adiantamentos | ✅ Concluída (falta você conferir com a API e confirmar a FNC-001 e a FNC-002) |
| 10 | Compras, fornecedores e estoque | Compra com nota (XML), recebimento, contagem, alertas | ✅ Concluída (falta você conferir com a API e confirmar a COM-001) |
| 11 | Cardápio do cliente e integrações | Cardápio público, taxa de entrega pelo Google, WhatsApp, impressão na Celark | ✅ Concluída (Google e WhatsApp ligam com as chaves dos itens 4 e 5 da seção 8; falta você confirmar a CAR-001) |
| 12 | Painel e relatórios | Indicadores da FIN-058, relatórios gerenciais | ✅ Concluída (falta você conferir com a API, com vendas de verdade) |
| 13 | Homologação | VPS, domínio, HTTPS, backup no Google Drive, acesso só pelo Wi-Fi do restaurante (EST-10), teste nos aparelhos do restaurante | 🟡 Em andamento: no ar em https://restaurantepizzaria2corações.com (HTTPS). O que falta está em `docs/HOMOLOGACAO.md`: configurar, testar no restaurante (QR codes, Celark, rede, aparelhos) e, por último, o backup no Google Drive |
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
| 02/12/2026 | 7b | Receber pagamento ligado à API: vários meios na mesma conta, parcial com distribuição proporcional (FIN-064), gorjeta, troco, destino do dinheiro (só o dinheiro no caixa entra na gaveta), proteção contra pagamento repetido, desfazer por reversão, remover a taxa de serviço, fechar a conta da mesa, devolução pendente até confirmar, lançamento posterior com horário real; caixa mostra o recebido fora da gaveta (`b6278b8`) |
| 02/12/2026 | 8 | Entregas ligadas à API: período do entregador (abre no primeiro despacho; com pendência antiga, só com ciência), "entreguei e recebi" com o meio de pagamento, pendência por pedido, repasse parcial em dinheiro ou Pix, remuneração pela taxa calculada paga à parte, ajustes com motivo, encerramento sem quitação; telas de Entregas, Minhas entregas e Meu acerto; cancelar pedido pago leva à devolução (`366eebe`) |
| 02/12/2026 | 9a | Financeiro ligado à API: contas financeiras com saldo calculado e saldo informado ao lado, contas a pagar com pagamento parcial, parcelas, recorrência, aviso de conta repetida e desfazer por reversão, pagamento pelo caixa, despesas do mês (inclusive as do caixa e a remuneração dos entregadores), fiado a partir do Receber pagamento com recebimento parcial, transferência entre contas (`c096f21`) |
| 02/12/2026 | 9b | Maquininha: vendas no cartão, vale e Pix na maquininha viram valores a receber, conciliação do repasse com a taxa da operadora nas despesas, taxas e prazos opcionais; repasse de taxa de serviço e gorjeta limitado ao que está com o restaurante; adiantamentos com acerto; retirada pessoal e ajuste de saldo pela tela, retirada também pelo caixa (`c1f5b60`) |
| 02/12/2026 | 10 | Compras ligadas à API: leitura do XML da NF-e no navegador, conferência com vínculo ao estoque e unidades por embalagem, contas a pagar pelas parcelas da nota, falta como pendência com o fornecedor, nota repetida recusada; fornecedores com cadastro, histórico e compra paga na hora; estoque com item novo, contagem, perda, mínimo e custo médio (`d9de868`) |
| 02/12/2026 | 11a | Cardápio do cliente ligado à API, sem login: catálogo do canal, aberto ou fechado pelo horário, pedido aguardando confirmação, acompanhamento pelo aparelho; cadastro de clientes com histórico, endereços, restrição e limite do fiado; horários e confirmação automática nas Configurações; a forma de pagamento escolhida no cardápio aparece no quadro como intenção (`a9afa0a`) |
| 03/12/2026 | 11b | Integrações: taxa de entrega pela rota do Google (base até 3 km e km excedente), manual só quando o cálculo falha e liberação fora da área com motivo; comandas automáticas na Celark do caixa pela tela da impressora e reimpressão pelo quadro; cupom não fiscal sob pedido; avisos pelo WhatsApp com aceite no cardápio e histórico; regra da taxa, dados do restaurante e situação das integrações nas Configurações. Decisões INT-001 a INT-003 |
| 03/12/2026 | 12 | Início e Relatórios ligados à API: faturamento pela conclusão do pedido ou fechamento da mesa, com cancelamento posterior descontado no dia em que acontece; almoço e noite pelo horário do pedido; comparação com o período anterior até o mesmo ponto; recebido por meio; despesas pelo vencimento; contas a pagar com as vencidas no total; saldo calculado com o informado ao lado; avisos (contas vencidas, caixa com diferença, maquininha atrasada, entregadores devendo, estoque baixo); sem a permissão do financeiro, o Início mostra só o operacional, também na API; relatórios de vendas (por dia ou semana, mais vendidos, planilha), caixa por turno, entregadores e serviço e gorjeta. Decisões REL-001 a REL-006 |
| 03/12/2026 | 13 (adiantado) | Acesso só pela rede do restaurante (EST-10): permissão "Entrar fora do restaurante" (gerente e entregadores já com ela), aparelhos do restaurante que mantêm o endereço da rede em dia, regra ligada em Configurações → Acesso, conferência a cada chamada, lista de nomes escondida e entrada pelo nome digitado fora da rede, sessão encerrada com aviso |
| 03/12/2026 | — | Configurações refeitas: navegação por tema, cada seção salva sozinha com "Desfazer", aviso de alteração não salva, quem altera cada seção e só consulta para quem não pode; permissão "Alterar configurações do dia a dia" (CFG-001); taxa de serviço, caixa, mesas e motivos de recusa com tela; dados do restaurante e taxa de entrega agora gravados no servidor |
| 03/12/2026 | — | Selo das contas financeiras: sigla e cor do banco (16 bancos, sem logos), ícone para maquininha e dinheiro, iniciais para outro banco; escolha no cadastro, "Trocar banco" nos cartões e selo nas listas de conta (Pago com, Saiu de, transferência, maquininha). Listas, calendários e sugestões com o tema do sistema |
| 03/12/2026 | — | Funcionários ligados à API (FUN-001 a FUN-003): cadastro com acesso ao sistema opcional, dar e tirar acesso, ficha com dados pessoais, salário mensal, quinzenal ou semanal gerando contas a pagar (até o fim do mês seguinte, refeitas quando o salário muda, canceladas no desligamento), documentos em PDF ou foto com auditoria de cada abertura, adiantamentos e acertos; dados pessoais e documentos só para os proprietários |
| 03/12/2026 | — | Desempenho: Início carrega só o período aberto (os outros por `/painel/vendas`, ao clicar); 34 índices para as buscas que crescem com o tempo; extrato das contas com as consultas em paralelo; Contas a pagar e despesas filtradas no banco; histórico de fornecedores do último ano, agrupado numa passada; esqueletos com o formato de cada tela até a primeira carga; Clientes em páginas de 50 com busca no servidor e "Carregar mais"; pacote inicial sem os dados de demonstração (151,8 → 137 kB comprimidos) e tela inicial do perfil pré-carregada na entrada; avisos dos pedidos em rajada juntados numa carga; impressora com leitura de reserva a cada 15 s. `npm run build:api` gera a versão com servidor |
| 03/12/2026 | — | Catálogo pela tela, para a virada: categorias e tamanhos (criar, renomear, ordenar, fatias, ativar; não desativa o que tem produto ativo), bordas e adicionais (preço por tamanho ou único, categorias em que valem, disponível para quando acaba, ativar) |
| 03/12/2026 | — | Formas de pagamento (PAG-002): bandeiras de vale (Alelo, Pluxee, Ticket, VR) nas Configurações, obrigatória no Receber pagamento, opcional para o entregador; taxa e prazo por bandeira na maquininha, com a do vale geral de reserva; "para onde vai cada meio"; atraso da cozinha configurável |
| 03/12/2026 | — | Atendimento (CLI-001, CLI-002): o telefone acha o cliente no Novo pedido e telefone novo vira cadastro; frete grátis e desconto na entrega; editar cliente, limite e restrição de crédito pela tela; fiado só para cliente cadastrado, com motivo na exceção (`9e250ed`) |
| 03/12/2026 | — | Entregadores (ENT-002): fundo de troco pela gaveta, devolvido no acerto; mudar o endereço recalcula a taxa e a remuneração; comprovante de acerto na tela e na bobina; Caixa passa a mostrar todos os tipos de movimento |
| 03/12/2026 | — | Estoque ligado à venda (EST-001): baixa automática ao ir para preparo e devolução no cancelamento; cardápio público esconde o que acabou; validade com aviso no Início e no Estoque; consumo de funcionário no Novo pedido, como débito dele; Configurações → Estoque e validade |
| 03/12/2026 | — | Horários (HOR-001): produto de outro turno some do cardápio digital e fica marcado para a equipe; feriados e datas especiais em Configurações → Horários; aviso no cardápio dos próximos 7 dias |
| 04/12/2026 | — | Comida por peso (VEN-001): produto por peso com preço do quilo; o peso é digitado por quem pesa, na mesa do garçom, no Novo pedido ou no caixa; o prato não vai para a cozinha. A mesa do garçom passa a acrescentar qualquer categoria. Telas do celular: tabelas em cartões e filtros em listas suspensas |
| 05/12/2026 | — | QR Code na mesa (MES-001): cada mesa com seu QR para imprimir em Configurações → Mesas (o proprietário troca o código se a foto vazar); o cliente pede, chama o garçom, pede e vê a conta e simula a divisão; o pedido espera a equipe confirmar e só então vai para a cozinha e a Celark; avisos com som em qualquer tela para garçons e caixa, e quem chega depois vê quem já assumiu, confirmou ou recusou. O QR do cardápio digital também passa a ser impresso pela tela |
| 05/12/2026 | — | Desconto na conta (PRC-005): o desconto manual sai do Novo pedido e da montagem da pizza e passa ao Receber pagamento, na conta toda (mesa ou pedido avulso), em R$ ou %, com motivo; a taxa de serviço é recalculada, o que já foi pago acima do novo total fica a devolver, pode ser trocado ou tirado com a conta aberta e entra repartido nos relatórios. Sabor da pizza (e a outra metade) se acha digitando no Montar pizza |
| 05/12/2026 | — | Retirada só com a conta quitada (PED-003): pedido de balcão ou retirada não sai como retirado com valor em aberto (o servidor recusa); no quadro, o botão vira "Receber pagamento" e a tela de receber oferece "Marcar como retirado" depois de pago; atalho "Receber pagamento" no cartão de balcão, como na mesa |
| 05/12/2026 | — | Esqueleto só quando a espera é de verdade: fica invisível nos primeiros 300 ms (nas telas rápidas nunca pisca) e recarregar depois de uma ação mantém a tela, sem voltar ao esqueleto |
| 07/12/2026 | — | Pedidos em Quadro ou Tabela: o toggle fica no aparelho (padrão, o quadro de sempre); a tabela tem uma linha por pedido com etapa, onde e quem, itens, tempo (atraso em vermelho), pagamento, total e a mesma ação e opções do cartão, presas à direita; filtro por etapa, ordem por etapa e o mais antigo primeiro, com Tempo e Total para reordenar; no celular, lista de cartões compactos |
| 07/12/2026 | — | Botão da etapa com a cor de para onde leva (a mesma bolinha das colunas): Enviar à cozinha em azul, Marcar como pronto em verde, Enviar com o entregador em grafite; concluir (servido, retirado) e Receber pagamento no vinho da casa; Recusar continua vermelho contornado. Tons escuros para o texto branco ter leitura |
| 07/12/2026 | — | Delivery na rua conclui pelo quadro de pedidos (FIN-048): o cartão e a linha da tabela ganham "Entregue", que pergunta como o cliente pagou o que faltava (dinheiro ou Pix com o entregador, cartão na maquininha) e conclui; o dinheiro e o Pix ficam como pendência do entregador da entrega, acertada em Entregas. "Voltou da rua sem entregar" continua em Alterar o pedido |
| 07/12/2026 | — | Pagar salário com desconto (FUN-004): a conta de salário tem "Pagar salário" para os proprietários, mostrando cada adiantamento e consumo em aberto; desconta tudo, uma parte ou nada, o resto continua devido para o próximo pagamento, e desfazer devolve o desconto. Atalho "Registrar consumo" na aba Adiantamentos do funcionário (abre o Novo pedido de balcão já com ele) |
| 07/12/2026 | — | Entrega que não deu certo (ENT-003): "Voltou sem entregar" com motivo e quanto o entregador recebe pela viagem, "Trocar o entregador" na rua (moto quebrou) e, na nova saída, a opção de cobrar nova taxa do cliente; no quadro de pedidos (Mais opções) e na tela de Entregas |
| 08/12/2026 | — | Testes de ponta a ponta em dia com as telas novas (entrada pelo nome, listas do tema, painéis de produto, promoção e cliente, ficha do funcionário, salvar por seção nas Configurações); as abas da ficha do funcionário não alargam mais a página no tablet |
| 08/12/2026 | — | Auditoria de usabilidade tela por tela, no notebook do caixa, no computador, no tablet e no celular (`docs/AUDITORIA_USABILIDADE.md`): 82 achados (4 altos), nove decisões para o proprietário e um plano em três lotes |
| 08/12/2026 | — | Lote 1 da auditoria de usabilidade: Entregas mostra cliente e endereço no computador, com "Entregue" em destaque; Novo pedido com o total e o envio sempre à vista (barra fixa no celular); "Sair sem salvar?" nas Configurações; menu inteiro no notebook, com Mesas; quadro em duas colunas no tablet; títulos das abas; copiar a linha digitável no Início funciona; mesas pelo número configurado no Novo pedido e na transferência (eram 12 fixas, UX-83); acabamentos em Entrar, Clientes, Funcionários, Relatórios e Configurações |
| 08/12/2026 | — | Lote 2 da auditoria: pagamento combinado obrigatório no delivery e visível para o entregador (PED-004); bebidas fora da cozinha, com "Vai para a cozinha" por produto (PED-005); garçom marca que a mesa pediu a conta, com pré-conta na Celark, e vê o total com serviço e as mesas com pedido pronto (MES-002); campainha na cozinha; entrada direta depois do código (EST-12); o botão Mapa do entregador passa a abrir o Google Maps |
| 08/12/2026 | — | Auditoria, lote 3 (primeira parte): corrigir e cancelar conta a pagar, com o desfazer do pagamento no mesmo painel (FNC-003); contagem de estoque às cegas (EST-003); "Para receber agora" no Caixa; avisos no topo do Início; no Histórico, atalho para a conta e o cupom (o "Reimprimir comanda" de lá nunca tinha funcionado) |
| 08/12/2026 | 13 | VPS na BorkCloud preparada: SSH só com chave, horário de São Paulo, sistema atualizado, atualizações de segurança automáticas (reinício às 4h30 quando preciso), Docker e firewall só com 22, 80 e 443. Registro em `infra/vps/README.md` |
| 08/12/2026 | 13 | Homologação no ar na VPS, em endereço provisório com HTTPS (`79-182-161-40.sslip.io`, certificado Let's Encrypt): compose de produção com o Caddy na frente, banco e API sem porta aberta, senha do banco gerada na VPS, publicação por `infra/vps/publicar.sh`; primeiro proprietário (Valdeci) criado com código provisório |
| 08/12/2026 | 13 | Domínio `restaurantepizzaria2corações.com` ligado à VPS no endereço principal e no `www` (DNS alterado pelo conector da Hostinger, CDN desligado, e-mail preservado); certificados HTTPS emitidos |
| 08/12/2026 | 13 | Roteiro da homologação (`docs/HOMOLOGACAO.md`); backup para o Google Drive preparado na VPS (exportação diária sem chave e cópia às 5h, decisão do proprietário), esperando a autorização da conta Google; confirmado que o servidor vê o endereço real de quem acessa |

## Pendências deixadas pelas etapas

| Etapa | Pendência | Vai para |
|-------|-----------|----------|
| 5 | ~~Esconder o produto fora do turno de venda~~ — feito em 03/12/2026: some do cardápio digital; a equipe vende com aviso (HOR-001) | — |
| 5 | ~~Cadastrar bordas, adicionais, categorias e tamanhos pela tela~~ — feito em 03/12/2026 (Produtos e cardápio, abas "Categorias e tamanhos" e "Bordas e adicionais") | — |
| 5 | ~~"Onde aparece" da promoção (banner, etiqueta ou aviso ao abrir o cardápio)~~ — decidido em 05/12/2026 (PRC-004 e): o selo da oferta no cardápio digital mostra o nome da promoção | — |
| 5 | ~~Novo pedido e Mesas usam a lista antiga~~ — com a API, leem o catálogo único por um adaptador (uma linha por pizza e tamanho). O cardápio do cliente continua na lista antiga | Etapa 11 |
| 6b | ~~Na tela: transferir só um item para outra mesa e acrescentar itens em pedido de balcão ou delivery já enviado~~ — feito em 04/12/2026 (PED-002, `30f649c`): "Levar para outra mesa" em cada item da mesa e "Acrescentar itens" no quadro | — |
| 6b | ~~Desconto em bebidas e itens de preço único~~ — resolvido em 05/12/2026 de outro jeito (PRC-005): o desconto passou a ser dado na conta toda, no Receber pagamento | — |
| 6a | ~~Cliente do delivery é digitado a cada pedido~~ — feito em 03/12/2026: o telefone acha o cliente e os endereços; telefone novo vira cadastro (CLI-001) | — |
| 7a | ~~Despesa paga no caixa ainda não aparece no Financeiro~~ — feito na 9a (Despesas do mês) | — |
| 7a | ~~Lançamento posterior (FIN-067) existe no backend; falta o campo de horário real na tela~~ — feito no Receber pagamento; nos movimentos do caixa ainda falta o campo | Quando a equipe pedir |
| 7b | ~~Dinheiro e Pix com o entregador só ficam registrados no pagamento~~ — feito na etapa 8 | — |
| 7b | Dividir a conta por itens e editar a distribuição entre produtos, serviço e entrega na tela (o backend já aceita a distribuição editada) | Quando a equipe pedir |
| 7b | ~~Tirar a taxa de serviço depois de paga deixava o serviço pago a mais e os produtos a menos na conta~~ — feito em 05/12/2026 (FIN-063): o serviço já pago passa a cobrir produtos e entrega, o excesso fica a devolver e o relatório de serviço deixa de contar essa taxa como recebida | — |
| 7b | ~~Fiado e conversão do saldo da mesa em conta a receber~~ — feito na 9a | — |
| 7b | ~~Pedido cancelado já pago não leva à devolução~~ — feito na etapa 8 | — |
| 8 | ~~Fundo de troco individual do entregador (FIN-049)~~ — feito em 03/12/2026: sai da gaveta e volta no acerto (ENT-002) | — |
| 8 | ~~Desconto ou frete grátis na taxa de entrega~~ — feito em 03/12/2026 no Novo pedido (CLI-001) | — |
| 8 | ~~Comprovante de acerto para imprimir (FIN-046)~~ — feito em 03/12/2026, na tela e na bobina (ENT-002) | — |
| 8 | ~~Mudança de endereço recalculando a taxa e a remuneração (FIN-039)~~ — feito em 03/12/2026, em Entregas (ENT-002) | — |
| 8 | ~~Remuneração paga no Pix ainda não aparece no Financeiro~~ — feito na 9a (sai da conta que recebe Pix) | — |
| 9a | ~~Retirada pessoal e adiantamento pagos pelo caixa~~ — feito na 9b | — |
| 9a | ~~Limite de crédito por cliente para o fiado~~ — feito na 11a; a tela do fiado escolhe o cliente cadastrado desde 03/12/2026 (CLI-002) | — |
| 9a | Anexar comprovante na despesa e na conta paga | Quando a equipe pedir |
| 9a | ~~Telas de ajuste de saldo e de retirada pessoal~~ — feito na 9b | — |
| 9b | Desfazer um repasse a funcionário, um adiantamento ou uma conciliação (hoje não há; a correção seria um lançamento novo) | Quando a equipe pedir |
| 9b | Uma venda da maquininha que a operadora repassa em duas vezes (parcelado no crédito) | Quando a equipe pedir |
| 9b | ~~Faturamento gerencial principal (FIN-058) e relatórios~~ — feito na etapa 12 | — |
| 10 | ~~Baixa automática do estoque pela venda~~ — feito em 03/12/2026: produto ligado a um item do estoque, N unidades por venda, ao ir para preparo (EST-001) | — |
| 10 | Devolução a fornecedor, cancelamento de compra e correção de compra recebida (FIN-019, FIN-028, FIN-029) | Quando a equipe pedir |
| 10 | Conferência em mais de uma etapa (parte hoje, parte amanhã) | Quando a equipe pedir |
| 10 | Leitor de código de barras na contagem e histórico de preço por fornecedor (FIN-031) | Quando a equipe pedir |
| 10 | Editar e inativar fornecedor | Quando a equipe pedir |
| 11a | Limitar envios repetidos no cardápio público e nas rotas do QR da mesa (proteção contra abuso) e HTTPS | Etapa 13 |
| 11a | ~~Datas especiais (feriados) e horário por produto pela tela~~ — feito em 03/12/2026 (HOR-001) | — |
| 11a | ~~Editar cliente, definir limite e restrição de crédito pela tela, escolher o cliente cadastrado no fiado~~ — feito em 03/12/2026 (CLI-001, CLI-002) | — |
| 11a | Meio a meio, bordas e adicionais no cardápio do cliente (hoje um sabor por pizza) | Quando a equipe pedir |
| 11b | Ligar o cálculo pela rota: chave do Google Maps no `.env` do servidor e o endereço do restaurante em Configurações (seção 8, item 4) | Quando a chave chegar |
| 11b | Ligar o WhatsApp: token, id do número e os seis modelos aprovados na Meta (seção 8, item 5) | Quando a conta chegar |
| 11b | Testar a impressão na Celark e configurar o Chrome do caixa para imprimir sem confirmação (seção 8, item 6) | Etapa 13 |
| 11b | Ver na tela o histórico de avisos de cada pedido (o backend já guarda) | Quando a equipe pedir |
| 12 | Contador de pedidos no menu: o número do protótipo saiu com a API; falta um contador real (pedidos aguardando ou em andamento) | Quando a equipe pedir |
| 12 | ~~Período livre ("Outras datas") no Início~~ — feito em 03/12/2026 (até um ano, comparado com o período anterior do mesmo tamanho). Nos Relatórios ainda só "Esta semana" e "Este mês"; o backend já aceita qualquer intervalo | Quando a equipe pedir |
| 13 | Acesso pela rede (EST-10): testar na VPS com o endereço real (`CONFIAR_PROXY=true`), marcar o computador do caixa, conferir o Wi-Fi do salão e só então ligar a regra (seção 8, item 19). Localmente todos os aparelhos chegam com o mesmo endereço, então a tela de entrada "fora do restaurante" só foi testada pelos testes automáticos | Etapa 13 |
| CFG | ~~QR code do cardápio para imprimir, nas Configurações~~ — feito em 05/12/2026, junto com o QR das mesas (MES-001). Falta imprimir os definitivos pelo domínio do servidor | Etapa 13, com o domínio definitivo |
| CFG | ~~Feriados e datas especiais pela tela~~ — feito em 03/12/2026 (HOR-001) | — |
| CFG | ~~Bandeiras de vale, conta de destino de cada meio e atraso na cozinha~~ — feito em 03/12/2026 (PAG-002). Validade dos produtos (FIN-024) feita em 03/12/2026 (EST-001) | — |
| FUN | ~~Funcionários (FUN-001 a FUN-003)~~ — feito em 03/12/2026 | — |
| FUN | ~~Consumo de funcionário (C-Q14)~~ — feito em 03/12/2026: balcão para o funcionário no Novo pedido, débito no saldo dele (EST-001) | — |
| FUN | ~~Backup da pasta de documentos (volume `arquivos`) junto com o banco~~ — feito em 05/12/2026 (EST-07a: o backup leva o banco, as fotos e os documentos). Falta o envio diário ao Google Drive (EST-07); "anexar comprovante" de despesa (9a) pode usar o mesmo armazenamento | Etapa 13 |
| FUN | Editar nome, função e celular pela tela de Funcionários (hoje pela tela de Usuários e permissões, só para quem tem acesso) e reativar desligado | Quando a equipe pedir |
| DES | Saldo das contas financeiras somado no banco (hoje o extrato inteiro é lido e somado na API, em paralelo); só pesa com muito histórico | Quando a equipe sentir lentidão no Financeiro |
| DES | ~~15 testes de ponta a ponta desatualizados~~ — feito em 08/12/2026: os testes seguem a entrada pelo nome, as listas do tema e as telas novas; a suíte inteira passa (159 de ponta a ponta, 98 de unidade). De quebra, as abas da ficha do funcionário rolavam a página no tablet (768 px) e agora rolam dentro do cartão | — |
| DES | ~~Lint do backend com 27 erros antigos~~ — feito em 05/12/2026: o `!` virou checagem de verdade (`existe`, que responde "não encontrado"); `npm run check` passa inteiro | — |
| DES | Relatórios de período longo (até um ano) somados no banco em vez de levar os pedidos à memória | Quando a equipe sentir lentidão nos Relatórios |
| 13 | No servidor: compressão gzip/brotli, cache longo para os arquivos com hash do frontend, HTTP/2; publicar com `npm run build:api` | Etapa 13 |
| AUD | Auditoria de usabilidade de 08/12/2026: ~~lotes 1 e 2~~ e a primeira parte do lote 3 entregues em 08/12/2026. Falta o resto do lote 3 (médias, baixas e sugestões, na seção 6 da auditoria), a D-09 (relatório de controle) e conferir com o servidor UX-12, UX-27, UX-45 e UX-80 | Depois da homologação, conforme o uso |
