# Documento Mestre — Restaurante e Pizzaria Dois Corações

| Campo | Valor |
|-------|-------|
| Versão | **1.5** |
| Data | 02/12/2026 |
| Aprovação | Proprietário, nas conversas de planejamento, na reconciliação de 01/12/2026 e nas respostas de 02/12/2026 |
| Repositório na escrita | branch `contratos-servicos`, commit `22a5db9` |
| Estado do sistema | Frontend simulado; backend autorizado em 02/12/2026 (DEC-13), com a fundação pronta (`docs/ARQUITETURA_BACKEND.md`): banco, migrações e auditoria, ainda sem regras de negócio nem autenticação. **Nenhuma regra deste documento está implementada só por estar aqui** (ver seção 9) |

Este documento é a **fonte única das regras de negócio** do sistema. Quando o código, um mock, um teste ou outro documento discordar dele, vale este documento, e a divergência é registrada na seção 9. Nenhuma regra é herdada de comportamento do protótipo (invariante 12).

### Changelog

| Versão | Data | Mudança |
|--------|------|---------|
| 1.0 | 01/12/2026 | Primeira versão. Consolida a Base (`docs/BASE_DOCUMENTO_MESTRE.md`), o pacote de transferência (FIN-001 a FIN-056, decisões estruturais), o pacote de decisões aprovadas (C-Q01 a C-Q16, FIN-057, REG-*) e as respostas e aceites do proprietário em 01/12/2026 (alocação de pagamento, gorjeta ao entregador, vale-refeição, consumo de funcionário, promoções sobrepostas e interpretações I-1 a I-8). Atribui IDs definitivos às regras REG-* |
| 1.1 | 01/12/2026 | Decisões de preparação para a implementação: infraestrutura (EST-04), sem contingência de internet (EST-05) e lançamento posterior com horário real (FIN-067), acesso total de Valdeci e Vanessa (EST-06), fórmula da taxa de entrega mantida (EST-02), taxa de serviço por canal (FIN-068), cadastros iniciais pelas telas. Seção 8 passa a listar todas as pendências, com dono e prazo |
| 1.2 | 02/12/2026 | **Backend autorizado** (DEC-13), começando pela fundação local. Backup diário no Google Drive (EST-07), virada com 3 a 7 dias em paralelo (EST-08), impressora já existente, perto do caixa, sem impressora na cozinha no início (EST-09). Novo item 17 (uso do PDV Elgin). Escala e cupons com código passam para fora da V1. Saem da seção 8 os itens 1, 8, 15 e 16; os itens 6 e 9 ficam com o que ainda falta |
| 1.3 | 02/12/2026 | Acesso por PIN no backend (D-11): valores iniciais de tentativas, bloqueio e duração da sessão na seção 6; entrega do PIN pela tela do proprietário |
| 1.4 | 02/12/2026 | Catálogo no backend (etapa 5): detalhes do cálculo de preço registrados como PRC-003, a confirmar |
| 1.5 | 02/12/2026 | Pedidos e comandas no backend (etapa 6): permissões de cancelar e transferir registradas como PED-001, a confirmar |
| 1.6 | 02/12/2026 | Pagamentos no backend (etapa 7b): quem recebe, desfaz, remove a taxa de serviço, fecha a mesa e devolve, e outros detalhes, registrados como PAG-001, a confirmar. 10% de taxa de serviço como valor de exemplo na seção 6 |
| 1.7 | 02/12/2026 | Entregas e acerto do entregador no backend (etapa 8): período, "entreguei e recebi", repasse, remuneração e permissões registrados como ENT-001, a confirmar |
| 1.8 | 02/12/2026 | Financeiro no backend (etapa 9a): contas financeiras, contas a pagar, fiado e despesas; permissões e detalhes registrados como FNC-001, a confirmar |
| 1.9 | 02/12/2026 | Maquininha, conciliação, repasse de serviço e gorjeta, adiantamentos e retirada pelo caixa (etapa 9b), registrados como FNC-002, a confirmar |
| 1.10 | 02/12/2026 | Compras, fornecedores e estoque no backend (etapa 10): permissões e detalhes registrados como COM-001, a confirmar |
| 1.11 | 02/12/2026 | Cardápio do cliente, clientes e horários no backend (etapa 11a): detalhes registrados como CAR-001, a confirmar; horários de exemplo no sistema (seção 6) |
| 1.12 | 03/12/2026 | Integrações (etapa 11b), com decisões do proprietário de 03/12/2026: taxa manual só quando o cálculo falha e liberação fora da área pela equipe (INT-001), avisos pelo WhatsApp (INT-002), comandas impressas na Celark do caixa e cupom sob pedido (INT-003). Item 7 da seção 8 resolvido quanto à cozinha. A partir desta versão, regra que falta é decidida com o proprietário antes de implementar |
| 1.13 | 03/12/2026 | Painel e relatórios (etapa 12), com decisões do proprietário de 03/12/2026: momento do faturamento e cancelamento depois da conclusão (REL-001), almoço e noite pelo horário do pedido (REL-002), despesas pelo vencimento (REL-003), o que cada pessoa vê no Início (REL-004), relatórios da V1 (REL-005) e saldo da projeção (REL-006) |
| 1.14 | 03/12/2026 | Acesso só pela rede do restaurante, com a permissão individual "Entrar fora do restaurante" (EST-10), a pedido da gerente e aprovado pelo proprietário; localização por GPS descartada |
| 1.15 | 03/12/2026 | EST-10 implementada (permissão "Entrar fora do restaurante", aparelhos do restaurante e regra em Configurações → Acesso, entrada pelo nome fora da rede); o teste com o endereço real fica para a homologação (item 19 da seção 8) |
| 1.16 | 03/12/2026 | Delegação das Configurações decidida pelo proprietário (CFG-001). Configurações refeitas: cada seção salva sozinha e mostra quem altera; dados do restaurante e taxa de entrega passaram a ser gravados de fato (antes ficavam só na tela); taxa de serviço, caixa, mesas e motivos de recusa ganharam tela; o "fundo fixo" saiu (FIN-009) |
| 1.17 | 03/12/2026 | Cadastro de funcionários, com decisões do proprietário de 03/12/2026: cadastro separado do acesso (FUN-001), salário como conta a pagar por pagamento, mensal, quinzenal ou semanal, sem folha automática (FUN-002), dados pessoais e documentos só com os proprietários (FUN-003). Itens 20 e 21 da seção 8 |
| 1.18 | 03/12/2026 | FUN-001 a FUN-003 implementadas; o salário usa a categoria "Funcionários" já existente. Consumo de funcionário (C-Q14) segue sem backend; backup dos documentos fica para a etapa 13 |
| 1.19 | 03/12/2026 | Bandeiras de vale (PAG-002), com decisões do proprietário de 03/12/2026; atraso da cozinha configurável (12 min) |
| 1.20 | 03/12/2026 | Atendimento (CLI-001, CLI-002), com decisões do proprietário de 03/12/2026: cliente do delivery achado pelo telefone e cadastrado sozinho, frete grátis e desconto na entrega, editar cliente, crédito e fiado só para cliente cadastrado. Altera FNC-001 (b) e CAR-001 (e) |
| 1.21 | 03/12/2026 | Entregadores (ENT-002), com decisões do proprietário de 03/12/2026: fundo de troco pela gaveta do caixa e devolvido no acerto (FIN-049), mudança de endereço recalculando a taxa pela rota (FIN-039), comprovante de acerto na tela e impresso (FIN-046) |
| 1.22 | 03/12/2026 | Estoque ligado à venda (EST-001), com decisões do proprietário de 03/12/2026: baixa automática de N unidades ao ir para preparo, proteção do cardápio público ligada, validade com aviso 3 dias antes sem bloqueio, consumo de funcionário como pedido de balcão (C-Q14 implementada). Parâmetros da seção 6 preenchidos |
| 1.23 | 03/12/2026 | Horário por produto e datas especiais (HOR-001), com decisões do proprietário de 03/12/2026 |
| 1.24 | 04/12/2026 | Comida por peso (VEN-001), com decisões do proprietário de 04/12/2026; o garçom acrescenta qualquer categoria na mesa |
| 1.25 | 04/12/2026 | Entrada pelo nome digitado, sem lista da equipe, com "lembrar meu nome neste aparelho" e nome de entrada único (EST-11), decisões do proprietário de 04/12/2026; a busca de produtos, estoque, clientes e pedidos ignora acento, maiúsculas e pontuação |
| 1.26 | 04/12/2026 | Uso pelo teclado no computador do caixa: código da entrada pelos números do teclado; F2 novo pedido, F4 pedidos, F6 caixa (conforme a permissão), "/" vai para a busca, "?" lista os atalhos; no novo pedido, setas e Enter escolhem e adicionam o produto da busca, "3*coca" adiciona 3, Ctrl+Enter envia; Ctrl+Enter registra o pagamento e confirma janelas; setas trocam a opção em grupos (tipo do pedido, forma de pagamento, filtros). No celular nada muda |
| 1.27 | 04/12/2026 | Mudanças no pedido depois de lançado (PED-002): trocar o tipo entre balcão, retirada e delivery, itens, observação e endereço no quadro, cliente e pagamento combinado, desfazer etapa e transferir item entre mesas |
| 1.28 | 04/12/2026 | Fotos da equipe e dos produtos (FOT-001) |
| 1.29 | 04/12/2026 | Cliente bloqueado (CLI-003) |
| 1.30 | 04/12/2026 | Endereço com CEP e cidades atendidas (CLI-004) |
| 1.31 | 04/12/2026 | Endereços com nome, escolhidos com um toque (CLI-005) |
| 1.32 | 05/12/2026 | Caixa: contagem às cegas, devoluções no turno e comprovante do fechamento (CX-001) |
| 1.33 | 05/12/2026 | Produtos no estoque com um toque e "Acabou" no lançamento (EST-002) |
| 1.34 | 05/12/2026 | Backup e restauração em Configurações, com senha, e backup automático diário (EST-07a) |
| 1.35 | 05/12/2026 | Promoções por dia da semana, editar, duplicar, encerrar e excluir (PRC-004) |
| 1.36 | 05/12/2026 | QR Code na mesa: pedir, chamar o garçom, ver e pedir a conta, simular a divisão, com avisos e som para a equipe (MES-001) |
| 1.37 | 05/12/2026 | Taxa de serviço removida depois de paga (FIN-063): o serviço já pago passa a cobrir produtos e entrega na conta; o relatório de serviço e gorjeta deixa de contá-lo como recebido |
| 1.38 | 05/12/2026 | Desconto na conta, dado no Receber pagamento, e sabor da pizza com sugestão ao digitar (PRC-005) |
| 1.39 | 05/12/2026 | Balcão e retirada só saem como retirados com a conta quitada ou no fiado; "Receber pagamento" no cartão do quadro (PED-003) |
| 1.40 | 07/12/2026 | Pagar o salário descontando o que o funcionário deve, total ou em parte (FUN-004); atalho "Registrar consumo" em Funcionários (C-Q14) |
| 1.41 | 07/12/2026 | Entrega que não deu certo: voltou sem entregar com motivo, troca de entregador na rua, viagem paga decidida na hora e nova taxa na nova saída (ENT-003) |
| 1.42 | 08/12/2026 | Auditoria de usabilidade tela por tela (`docs/AUDITORIA_USABILIDADE.md`): nenhuma regra muda; nove decisões para o proprietário entram como item 25 da seção 8.2 |
| 1.43 | 08/12/2026 | Decisões da auditoria de usabilidade: entrada direta (EST-12), pagamento combinado obrigatório no delivery (PED-004), o que vai para a cozinha por produto (PED-005), contagem de estoque às cegas (EST-003), corrigir conta a pagar e despesa (FNC-003), problema na entrega só por telefone (ENT-004), mesa pediu a conta pelo garçom e total com serviço (MES-002). Item 25 da seção 8 fica só com a D-09 |
| 1.44 | 08/12/2026 | Lote 2 da auditoria implementado: EST-12, PED-004, PED-005 e MES-002 |
| 1.45 | 08/12/2026 | Implementadas FNC-003 (corrigir e cancelar conta a pagar, com o desfazer do pagamento no mesmo painel) e EST-003 (contagem de estoque às cegas) |
| 1.46 | 08/12/2026 | VPS contratada na **BorkCloud** (não na Hostinger): EST-03, EST-04, EST-07 e itens 2 e 3 da seção 8 atualizados |
| 1.47 | 08/12/2026 | Domínio ligado à VPS no endereço principal (item 2 resolvido); o e-mail continua na Hostinger |
| 1.48 | 08/12/2026 | EST-07: cópia no Google Drive sem criptografia e guardada para sempre, por decisão do proprietário |
| 1.49 | 08/12/2026 | Avisos à equipe, na tela e com som, e notificações com o celular bloqueado antes da virada (AVI-001) |
| 1.50 | 09/12/2026 | Cardápio do cliente com um cartão por produto, pizza por tamanho (Broto e Tradicional) escolhida num painel, pôr e tirar no próprio cartão, foto no formato do cadastro e duas colunas na tela grande; no cadastro, o tipo do produto segue a categoria (CAR-002) |
| 1.51 | 09/12/2026 | Auditoria do cadastro e da venda de pizzas (docs/AUDITORIA_PIZZAS_E_CARDAPIO.md) e decisões do proprietário sobre meio a meio e observação no cardápio do cliente (CAR-003) |
| 1.52 | 09/12/2026 | CAR-003 implementada: painel de montar a pizza no cardápio do cliente e no QR da mesa (tamanho, meio a meio, borda, adicionais, observação), carrinho com Alterar; cadastro com foto já no produto novo, categoria e tipo também ao editar e "vende neste tamanho" |
| 1.53 | 09/12/2026 | Cardápio do cliente com Mais pedidos, categorias com desenho, barra de baixo (Cardápio, Pedidos, Histórico, Favoritos) e borda e adicionais por busca (CAR-004) |
| 1.54 | 09/12/2026 | Busca no cardápio do cliente; fidelidade colecionável com selos, adesivos surpresa e troféus, sem prêmio por enquanto (FID-001); pendências 26 (prêmio da fidelidade) e 27 (borda de catupiry padrão) |
| 1.55 | 09/12/2026 | Cardápio pelo turno (CAR-005, altera HOR-001 a) e promoções com imagem, link e o tipo "Só divulgação" no carrossel do cardápio (PRM-001) |
| 1.56 | 09/12/2026 | Fidelidade: coleção de 24 adesivos, adesivos de edição limitada nas datas comemorativas, adesivo favorito no topo do cardápio e comemoração da conquista (FID-002, altera FID-001 c) |
| 1.57 | 10/12/2026 | Cardápio lembra o nome e o telefone neste celular; álbum só por pedido aceito; recuperação do álbum em outro celular pelo primeiro pedido (FID-003) |
| 1.58 | 10/12/2026 | Número da pizza no cardápio e borda padrão (CAR-006); cardápio noturno de pizzas cadastrado pela lista do proprietário (65 sabores e 5 bordas); pendência 27 resolvida; pendências 29 (pizzas de escolha) e 30 (promoção fixa de R$ 35) |
| 1.59 | 10/12/2026 | Fotos: dica da proporção, colar imagem e foto por link (FOT-002); Novo pedido em lista por sabor e busca na página de Produtos |
| 1.60 | 10/12/2026 | Tela de entrada com apresentação animada; limpar e "lembrar mais tarde" nos avisos do sino (AVI-002) |
| 1.61 | 10/12/2026 | Um som para cada tipo de aviso e vibração diferente nas notificações do celular (AVI-003) |
| 1.62 | 10/12/2026 | Pedido de mesa lançado pelo garçom avisa o caixa com um toque (AVI-004) |

### Limites de integridade desta versão

1. **FIN-001 a FIN-056 estão em forma resumida.** O texto vem do pacote de transferência, que se declara "reconstituição resumida das confirmações", e não do texto original integral. Os critérios de aceite (seção 10) foram escritos sobre o resumo. Quando o texto original for anexado, ele prevalece e a diferença entra no changelog.
2. Os textos de C-Q09, C-Q10, C-Q12, C-Q16.1, C-Q16.3 e C-Q16.5 também vieram resumidos, e o próprio pacote pede conferência da redação integral.
3. Tratamento fiscal, contábil e trabalhista (faturamento, taxa de serviço, gorjetas, repasses) **depende de validação por profissional**. As classificações daqui são **gerenciais**.

---

## Sumário

1. [Glossário](#1-glossário)
2. [Invariantes](#2-invariantes)
3. [Esquema de IDs e estados](#3-esquema-de-ids-e-estados)
4. [Registro de decisões](#4-registro-de-decisões)
5. [Regras consolidadas por tema](#5-regras-consolidadas-por-tema)
6. [Parâmetros operacionais](#6-parâmetros-operacionais)
7. [Fora do escopo da V1](#7-fora-do-escopo-da-v1)
8. [Itens em aberto](#8-itens-em-aberto)
9. [Protótipo: comportamentos superados](#9-protótipo-comportamentos-superados)
10. [Critérios de aceite](#10-critérios-de-aceite)
11. [Matriz de origem](#11-matriz-de-origem)

---

## 1. Glossário

Os termos abaixo têm sentido fixo em todo o sistema, nas telas, no código e nos relatórios.

| Termo | Definição |
|-------|-----------|
| **Comanda** | Conta aberta de uma mesa. Há no máximo uma comanda aberta por mesa, e ela reúne vários pedidos (D-10) |
| **Pedido** | Conjunto de itens com número global, canal e estado único (D-08, D-12). Itens acrescentados a uma mesa depois de um pedido servido formam um novo pedido na mesma comanda |
| **Conclusão do pedido** | Momento em que o pedido é servido (salão), retirado (balcão ou retirada) ou entregue (delivery). É quando o faturamento é reconhecido (FIN-058) |
| **Pagamento** | Registro de um valor pago pelo cliente para um pedido ou comanda, com identificador, meio, recebedor efetivo, destino e composição por componente (FIN-051, FIN-061). Só reduz o saldo quando **confirmado** |
| **Intenção de pagamento** | Forma de pagamento escolhida pelo cliente no cardápio. Não é pagamento (FIN-035) |
| **Componentes da conta** | Produtos líquidos de desconto, taxa de entrega, taxa de serviço e gorjeta. Cada pagamento é atribuído a eles (FIN-061) |
| **Movimento de dinheiro** | Linha do livro financeiro que registra a entrada ou a saída real de dinheiro num caixa ou numa conta financeira |
| **Movimento interno** | Sangria, suprimento, fundo de troco do caixa ou do entregador e transferência entre contas. Não é receita nem despesa (FIN-008, FIN-013, FIN-049) |
| **Conta financeira** | Lugar onde o restaurante guarda dinheiro: caixa físico, conta bancária, conta interna da maquininha. Saldo = saldo inicial + movimentos (FIN-014) |
| **Saldo interno × saldo real** | O interno é o calculado pelo sistema; o real é o do banco ou da gaveta. Podem divergir; a conferência registra a diferença e não sobrescreve o interno (FIN-014, FIN-015) |
| **Recebível** | Valor que alguém deve ao restaurante: fiado convertido (FIN-005), venda em cartão ou vale aguardando repasse da operadora (FIN-015). Recebível não é dinheiro recebido |
| **Pendência do entregador** | Valor recebido do cliente pelo entregador (dinheiro, ou Pix na conta pessoal dele) que ainda não chegou ao restaurante (FIN-053) |
| **Repasse** | (a) Do entregador ao restaurante, quitando uma pendência (FIN-053, FIN-054); (b) do restaurante a funcionários, de taxa de serviço e gorjeta (FIN-059). Repasse nunca é venda, receita nem novo pagamento do cliente |
| **Remuneração do entregador** | Valor devido ao entregador pelas entregas. É despesa operacional e é distinta da taxa cobrada do cliente e do dinheiro que ele arrecadou (invariante 6, FIN-058) |
| **Acerto** | Conferência por entregador e período entre o que ele recebeu, o que devolveu, a remuneração e as pendências (FIN-043) |
| **Estorno ou reembolso** | Devolução real de dinheiro ao cliente. Fica pendente até a saída real ser confirmada (FIN-016) |
| **Reversão administrativa** | Correção de um registro errado por um lançamento inverso vinculado, seguido do lançamento correto. Não movimenta dinheiro (FIN-050) |
| **Cancelamento parcial** | Remoção de um item ou redução da quantidade num pedido confirmado (C-Q03) |
| **Alteração de pedido** | Acréscimo, substituição ou outra mudança que não remova nem reduza item (FIN-037) |
| **Adiantamento** | Dinheiro adiantado a um funcionário, descontado no acerto dele (FIN-011). Na Base e no protótipo era chamado de "vale"; o termo "vale" fica reservado ao **vale-refeição** |
| **Autorizado** | Pessoa com a permissão específica para a operação, concedida individualmente (C-06, D-06). Toda operação "por autorizado" grava quem autorizou |
| **Auditoria** | Registro de autor, autorizador, data e hora, motivo e valores antes e depois |

## 2. Invariantes

Valem para todas as telas, APIs e transações. Uma implementação que viole qualquer uma está errada, mesmo que passe nos testes de tela.

1. Um evento financeiro real não pode gerar duas entradas ou saídas no mesmo livro de caixa ou conta.
2. Pagamento confirmado do pedido não é sinônimo de dinheiro já entregue ao restaurante.
3. Repasse de entregador não é nova venda, nova receita nem segundo pagamento do cliente.
4. Reembolso efetivo é diferente de reversão administrativa de registro incorreto.
5. Conta a receber de fiado não é dinheiro recebido.
6. Remuneração do entregador é distinta da taxa cobrada ao cliente e do dinheiro arrecadado por ele, mesmo quando os valores coincidirem.
7. Movimento interno (sangria, suprimento, fundo de troco, transferência) não é receita nem despesa.
8. Estoque físico só muda por evento real autorizado, e não por simples registro de compra.
9. Histórico confirmado não é sobrescrito; correções são eventos vinculados e auditados.
10. Permissões sensíveis são aplicadas no backend, não só por menu oculto.
11. Um pedido tem um identificador global estável; seus estados são centralizados.
12. Quando uma regra estiver ausente, marca-se lacuna; não se herda automaticamente comportamento de mock.
13. Valores monetários são guardados e calculados em centavos inteiros. *(Nova na v1; deriva da FIN-061.)*

## 3. Esquema de IDs e estados

**Famílias de ID**

| Família | Conteúdo |
|---------|----------|
| `EST-xx` | Decisões estruturais e de tecnologia (no pacote, sem número: "Estrutura", "Entrega", "Tecnologia") |
| `C-xx` | Achados da Base resolvidos no planejamento (C-03 a C-12) |
| `D-xx` | Divergências do design resolvidas (D-01 a D-15) |
| `DEC-xx` | Decisões 1 a 16 da Base |
| `C-Qxx` | Questões da auditoria de rastreabilidade, já decididas |
| `FIN-xxx` | Regras financeiras e operacionais |
| `PRC-xxx` | Regras de preço, promoção e desconto |

**Mapeamento dos IDs provisórios**

| ID provisório | ID definitivo | Observação |
|---------------|---------------|------------|
| Estrutura | EST-01 | — |
| Entrega | EST-02 | Alterada pela C-Q04 quanto à remuneração |
| Tecnologia | EST-03 | — |
| REG-DESC-01 | PRC-001 | — |
| REG-FIN-058 | FIN-058 | Absorve a C-Q01, que repetia a mesma regra |
| REG-FIN-059 | FIN-059 | — |
| REG-FIN-060 | FIN-060 | Lida junto com a FIN-059 (seção 5.5) |
| REG-FIN-061 | FIN-061 | — |
| REG-FIN-062 | FIN-062 | — |
| REG-FIN-063 | FIN-063 | — |

Não há colisão: nenhum ID `REG-*`, `FIN-058` ou maior existia antes desta versão.

**Estados de uma decisão:** `aprovada`; `aprovada com alteração` (texto original mantido e alteração indicada); `superada por <ID>`; `incorporada em <ID>`; `em aberto`.

**Fontes citadas na coluna "Origem":**
- **[PT]** pacote de transferência;
- **[PD]** pacote de decisões aprovadas;
- **[R01]** resposta ou aceite do proprietário na reconciliação de 01/12/2026;
- **[R02]** resposta do proprietário no chat de 02/12/2026;
- **[R03]** resposta do proprietário no chat de 03/12/2026 (integrações, painel e relatórios, acesso pela rede do restaurante);
- **[IMPL]** detalhe decidido na implementação, onde as regras não dizem; fica marcado até o proprietário confirmar;
- **[Base]** `docs/BASE_DOCUMENTO_MESTRE.md`.

---

## 4. Registro de decisões

### 4.1 Estrutura, acesso e segurança

| ID | Regra | Origem | Estado |
|----|-------|--------|--------|
| EST-01 | Um único caixa físico em operação por vez; dois turnos diários, dia e noite. | [PT] | aprovada |
| EST-03 | Frontend em React, TypeScript, Vite e Tailwind; backend planejado em Node e TypeScript, PostgreSQL e Docker numa VPS (BorkCloud, contratada em 08/12/2026; o plano inicial era a Hostinger); testes de ponta a ponta com Playwright. | [PT] | aprovada; backend autorizado em 02/12/2026 (DEC-13) |
| EST-04 | **Ambientes.** O desenvolvimento e a validação são feitos localmente, com Docker Compose, na máquina do responsável; os aparelhos do restaurante podem testar pela rede Wi-Fi local. Depois, a mesma configuração é publicada numa **VPS** (BorkCloud, contratada em 08/12/2026; o plano inicial era a Hostinger), primeiro em homologação (subdomínio com dados fictícios) e depois em produção. Senhas e endereços ficam fora do Git; o banco não é exposto à internet; HTTPS automático. A produção começa sem os dados de teste. | [R01] (A2) | aprovada |
| EST-05 | **Sem contingência de internet.** Se a internet do restaurante cair, a equipe anota em papel e lança no sistema quando a conexão voltar (FIN-067). Não há internet de reserva nem servidor local na V1. | [R01] (A4) | aprovada |
| EST-06 | **Acesso total.** Valdeci (proprietário) e Vanessa (cargo exibido: gerente) têm as mesmas permissões totais, inclusive permissões, parâmetros financeiros sensíveis e integrações (D-06). O perfil-base gerente com acesso limitado (C-09) continua reservado para um futuro gerente. O sistema impede remover ou rebaixar a última conta com acesso total. A equipe é cadastrada pelos proprietários na tela de Funcionários. | [R01] | aprovada |
| EST-07 | **Backup.** Uma cópia do banco por dia, criptografada, enviada para uma pasta no **Google Drive** dos proprietários, fora do servidor (VPS). A restauração é testada antes da virada. | [R02] (item 8) | aprovada; **decisão do proprietário de 08/12/2026: a cópia no Google Drive vai sem criptografia e nada é apagado do Drive** (na VPS continuam os 7 automáticos, trancados com a chave do servidor). Preparada em `infra/vps/backup-drive.sh`; falta autorizar a conta Google |
| EST-07a | **Backup e restauração em Configurações** (decisões do proprietário em 05/12/2026), antes do envio diário ao Google Drive (EST-07, na VPS). Só os **proprietários**. (a) **Baixar backup:** um arquivo só com o banco inteiro e as fotos e documentos, **criptografado com uma senha** escolhida ao baixar (mínimo 8 caracteres); sem a senha, o arquivo não abre, e a senha perdida não se recupera. (b) **Backup automático:** o servidor gera um por dia, de madrugada, e guarda os **7 últimos**; aparecem em Configurações para baixar com senha. (c) **Restaurar:** escolher o arquivo e a senha; o sistema mostra a data e o conteúdo do backup, pede para digitar **RESTAURAR** e, antes de substituir, **guarda sozinho uma cópia do estado atual**. Backup de versão anterior do sistema é atualizado sozinho; backup de versão mais nova é recusado. Depois de restaurar, todos entram de novo. | [R03] (pedido do proprietário em 05/12/2026) | aprovada |
| EST-08 | **Virada com uso em paralelo.** Nos primeiros **3 a 7 dias** a equipe usa o sistema e mantém o controle atual ao mesmo tempo, conferindo caixa e pedidos. Ao fim do período, os proprietários decidem quando só o sistema passa a valer. A data da virada ainda será definida (seção 8, item 9). | [R02] (item 9) | aprovada |
| EST-09 | **Impressora.** O restaurante já tem uma térmica **Celark CE-01509R**, 203 dpi, com USB, Wi-Fi e rede por cabo; a porta RJ11 dessas impressoras costuma ser a da gaveta de dinheiro. A preferência é ligá-la **pela rede**, para que qualquer aparelho imprima por meio do servidor. A compatibilidade com o padrão ESC/POS e a largura do papel são confirmadas num teste de impressão. Ela fica **perto do caixa** e imprime contas, comprovantes e o resumo do turno. **Nesta primeira fase a cozinha não tem impressora.** | [R02] (item 6) | aprovada; teste pendente |
| EST-10 | **Acesso só pelo restaurante.** Sem a permissão individual **"Entrar fora do restaurante"**, a pessoa só entra e só usa o sistema conectada ao **Wi-Fi do restaurante**; a regra vale a cada uso, não só na entrada (sessão aberta no restaurante e usada de casa é recusada). A rede é reconhecida pelo endereço de internet (IP) do restaurante, mantido em dia pelo computador do caixa marcado como aparelho do restaurante, porque a operadora pode mudar o endereço. Fora da rede, a tela de entrada não mostra a lista de nomes. Têm a permissão, de início: proprietários, a gerente e os entregadores (que trabalham na rua e só veem as próprias entregas e o próprio acerto). Garçons, caixa e cozinha, só no restaurante; nos dados móveis (4G) eles não entram. Se a operadora trocar o endereço com o computador do caixa desligado, quem não tem a permissão só volta a entrar depois que o caixa abrir o sistema; a regra pode ser desligada por um proprietário de qualquer lugar. Só os proprietários marcam aparelhos e ligam a regra, e só de dentro da rede; o último aparelho não pode ser removido com a regra ligada. A localização do aparelho (GPS) **não** é usada: é fácil de falsificar, depende de autorização e erra dentro do prédio. | [R03] (pedido da Vanessa, aprovado pelo proprietário em 03/12/2026) | aprovada; implementada em 03/12/2026, falta testar na VPS (item 19 da seção 8) |
| EST-11 | **Entrada pelo nome.** A tela de entrada **não mostra a equipe**, nem dentro do restaurante: a pessoa digita o **nome ou o apelido** do cadastro (sem diferença de acento e maiúscula) e o código de 4 números. Nome inexistente e código errado dão a mesma mensagem, "Nome ou código incorreto", para ninguém descobrir quem tem acesso tentando nomes. A caixa **"Lembrar meu nome neste aparelho"** (marcada por padrão) guarda só o nome da última pessoa que entrou, nunca o código; na próxima vez a tela abre direto no código, com "Não é você?" para trocar de pessoa, o que apaga o nome lembrado. O nome e o apelido de quem usa o sistema são **únicos** entre as pessoas ativas com acesso: o cadastro, a alteração, a reativação e o "dar acesso" recusam um nome ou apelido já usado por outra (quem foi desligado libera o nome). Fora da rede continua valendo a EST-10. | [R03] (pedido do proprietário em 04/12/2026) | aprovada; implementada em 04/12/2026 |
| EST-12 | **Entrada direta** (D-08). Depois do código certo, a pessoa vai direto para a tela inicial do perfil, com um aviso rápido "Bom trabalho, Nome"; sai a tela intermediária com o botão Continuar. | [R03] (decisão do proprietário em 08/12/2026, auditoria de usabilidade) | aprovada; implementada em 08/12/2026 |
| CFG-001 | **O que se delega nas Configurações** (D-06). Uma permissão individual, **"Alterar configurações do dia a dia"**, deixa alterar horários, confirmação dos pedidos do cardápio, quantidade de mesas e motivos de recusa. Dados do restaurante, taxa de entrega, taxa de serviço, caixa (limite de aviso e categorias de despesa), acesso pela rede e permissões continuam **só com os proprietários**. Ninguém recebe a permissão por padrão: um proprietário concede. Quem a tem vê as Configurações e consulta as outras seções sem alterar; a regra vale também na API. Cada seção é salva separadamente, com auditoria. | [R03] (resposta do proprietário em 03/12/2026) | aprovada; implementada em 03/12/2026 |
| C-06 | Atendente e garçom compartilham perfil-base, com permissões individuais e tela inicial configurável entre Pedidos e Mesas. | [PT] | aprovada |
| C-09 | Perfil gerente disponível para o futuro, com Financeiro e Relatórios por permissão específica. | [PT] | aprovada |
| D-03 | Menu inferior do garçom por permissão; Cardápio interno para consultar e adicionar a pedidos, distinto do cardápio público. | [PT] | aprovada |
| D-04 | Entregador acessa dados pessoais, PIN, histórico e acertos pelo avatar, sem aba inferior Perfil. | [PT] | aprovada |
| D-05 | A cozinha usa o **perfil-base de atendente**, com permissões próprias para ver pedidos e atualizar o preparo; não altera preços, descontos nem pagamentos; restrição aplicada no backend. | [PT]; texto confirmado em [R01] (S-2) | aprovada |
| D-06 | Valdeci e Vanessa têm Configurações completas; só os proprietários alteram permissões, parâmetros financeiros sensíveis e integrações; seções não sensíveis podem ser delegadas por permissão (quais, na CFG-001); tudo com auditoria e controle no backend. | [PT] | aprovada |
| D-11 | PIN inicial de 4 dígitos gerado automaticamente; troca obrigatória no primeiro acesso; reset autorizado; guardado como hash; limite de tentativas. O PIN gerado aparece **uma vez** na tela de quem cadastrou ou redefiniu, que o entrega à pessoa; PINs com números todos iguais ou em sequência são recusados. | [PT]; entrega e PIN fraco definidos na implementação (v1.3) | aprovada |
| C-Q16.4 | Procedimento administrativo controlado para pedidos da LGPD (acesso, correção, exportação quando cabível, avaliação de eliminação ou anonimização, revogação), com verificação de identidade, protocolo e auditoria, respeitando retenção legal e integridade financeira; sem portal automatizado na V1. | [PD] | aprovada |

> **Nota sobre D-05.** O pacote de decisões aprovadas menciona "perfis-base atendente/garçom e cozinha". Prevalece o texto da D-05 original: não existe perfil-base próprio da cozinha. Como as permissões são individuais, o efeito prático é o mesmo.

### 4.2 Pedidos, cardápio digital e horários

| ID | Regra | Origem | Estado |
|----|-------|--------|--------|
| HOR-001 | **Horário por produto e datas especiais** (decisões do proprietário em 03/12/2026). (a) O produto marcado só para um turno (ex.: refeição só no almoço) ~~**some do cardápio digital** fora dele~~ → aparece no fim da categoria, sem poder pedir, com o aviso do turno (CAR-005, 09/12/2026), e o pedido do cliente com ele é recusado antes de tirar número. A equipe vê o produto marcado ("Só no almoço") no Novo pedido e nas Mesas e **pode vender** assim mesmo. Fora do expediente nada é escondido (o cardápio já não aceita pedido). (b) **Feriados e datas especiais pela tela** (Configurações → Horários): em cada data, fechado o dia todo ou só alguns turnos, com os horários normais deles; quem altera é quem muda os horários. (c) O cardápio digital **avisa os clientes** das datas especiais dos próximos 7 dias, numa faixa discreta no topo. | [R03] (resposta do proprietário em 03/12/2026) | aprovada; implementada em 03/12/2026 |
| C-05 | Pedidos do cardápio digital exigem confirmação manual por padrão, com opção configurável de confirmação automática; fora do horário o cliente consulta o cardápio, mas não conclui novos pedidos. | [PT] | aprovada |
| C-07 | Entregador escolhido manualmente por autorizado, no Quadro de Pedidos ou em Entregas; estado único do pedido e da entrega. | [PT] | aprovada |
| D-08 | Pedido único com estados centralizados e sincronização em tempo real entre Quadro e Cozinha. | [PT] | aprovada |
| D-10 | Uma comanda aberta por mesa, com vários pedidos; transferência de itens ou pedidos autorizada e auditada. | [PT] | aprovada |
| D-12 | Número sequencial único, contínuo e global, sem reinício diário, gerado no backend na criação efetiva do pedido. | [PT] | aprovada; detalhada pela C-Q10 |
| C-Q10 | O número é gerado na criação efetiva do pedido, inclusive no envio válido pelo cardápio digital, sem esperar a confirmação da equipe. **Envio rejeitado pela validação** (fora do horário, dados inválidos, produto bloqueado) não recebe número. **Pedido recusado pela equipe** já foi criado e mantém o número. | [PD]; interpretação aceita em [R01] (I-5) | aprovada |
| D-13 | WhatsApp oficial: saudação com link do cardápio; notificações opcionais configuráveis, com consentimento, modelos, histórico e registro de falhas; sem chatbot nem pedidos pela conversa. | [PT] | aprovada |
| C-Q03 | Remover um item inteiro ou reduzir a quantidade num pedido confirmado é **cancelamento parcial** e segue a FIN-001 (permissão, motivo, auditoria, recálculo e eventual estorno real pela FIN-016). Acréscimos, substituições e outras mudanças são alteração e seguem a FIN-037. Em etapas avançadas, avaliam-se as implicações operacionais do cancelamento parcial; essa avaliação não se aplica às alterações comuns. | [PD] | aprovada |
| PED-001 | **Quem cancela e transfere** (interpretação da implementação, a confirmar): cancelar item ou pedido e transferir itens ou a comanda entre mesas exigem a permissão "Cancelar ou recusar pedidos"; acrescentar itens exige "Criar e editar pedidos". Cancelar depois de pronto é permitido, com motivo, e fica destacado na linha do tempo. | [IMPL] (v1.5) | aprovada pelo desenvolvimento; confirmar com o proprietário |
| PED-002 | **Mudanças no pedido depois de lançado** (decisões do proprietário em 04/12/2026). (a) **Trocar o tipo:** balcão, retirada e delivery trocam entre si; a mesa continua com a comanda (transferência de mesa e de item) e quem na mesa quer levar algo faz um pedido de balcão. Vale em qualquer etapa até sair para entrega; com o pedido na rua, primeiro "voltou da rua sem entregar". Virar delivery pede nome, telefone e endereço, com a taxa pela rota (ou manual com motivo, EST-02); deixar de ser delivery tira endereço, taxa e entregador. Os itens **mantêm o preço** combinado; a taxa de serviço passa a ser a do canal novo; se o cliente já pagou, a diferença fica a cobrar ou a devolver na conta (FIN-016), como na troca de endereço. Com o pedido na cozinha, a mudança fica destacada (FIN-038). (b) **No quadro de pedidos**, para balcão, retirada e delivery: acrescentar itens, cancelar item (PED-001), trocar a observação de um item já enviado (a cozinha recebe a alteração impressa) e trocar o endereço. (c) **Cliente e pagamento combinado:** nome, telefone e a forma combinada (ex.: troco para R$ 100 que virou Pix) podem ser trocados, com registro na linha do tempo. (d) **Desfazer etapa:** voltar para preparo, voltou da rua sem entregar e reabrir pedido concluído de balcão ou retirada. (e) **Transferir item entre mesas** pela tela da mesa (D-10, PED-001). Trocar tipo, cliente, pagamento combinado, observação e endereço exigem "Criar e editar pedidos"; tudo fica na auditoria com antes e depois. | [R03] (pedido do proprietário em 04/12/2026) | aprovada |
| PED-003 | **Retirada só com a conta quitada** (decisões do proprietário em 05/12/2026). (a) Pedido de **balcão ou retirada** só passa a **retirado (concluído)** quando não falta nada a receber: pago, quitado pelo consumo de funcionário (C-Q14) ou com o que falta **deixado no fiado** (FIN-005). Com valor em aberto, o servidor recusa e o botão do cartão no quadro vira **"Receber pagamento"**, que leva à tela de receber; ali, pago o pedido pronto, aparece **"Marcar como retirado"**. (b) O cartão de balcão e retirada em preparo ou pronto tem o atalho **"Receber pagamento"** em Mais opções, como a mesa, para o cliente pagar antes de a comida ficar pronta ("Ver a conta" quando já está pago). (c) A **mesa não muda**: o pedido servido não depende do pagamento, porque a conta é da comanda e só fecha quitada (FIN-002). O **delivery** também não muda: o entregador conclui a entrega e informa o recebimento (ENT-001). | [R03] (pedido do proprietário em 05/12/2026) | aprovada; implementada em 05/12/2026 |
| PED-004 | **Pagamento combinado no delivery** (D-01). No pedido de delivery lançado pela equipe, a forma de pagamento combinada é **obrigatória**: Pix (já pago ou na entrega), dinheiro (com "troco para", opcional) ou cartão na entrega. Na retirada, é opcional. É o mesmo campo que a PED-002 (c) permite trocar depois. O entregador vê a forma combinada e o troco no cartão da entrega. | [R03] (decisão do proprietário em 08/12/2026, auditoria de usabilidade) | aprovada; implementada em 08/12/2026 |
| PED-005 | **O que vai para a cozinha** (D-02). Cada produto tem a opção "vai para a cozinha": ligada por padrão em pizzas e refeições, desligada em bebidas. Produto desligado não aparece na tela da cozinha nem na comanda impressa da cozinha; sai direto para o garçom ou o balcão. Produto por peso continua fora da cozinha (VEN-001). | [R03] (decisão do proprietário em 08/12/2026, auditoria de usabilidade) | aprovada; implementada em 08/12/2026 |
| C-Q16.1 | O calendário de horários especiais e feriados prevalece sobre os horários semanais nas datas configuradas e depois volta à rotina. Fora do expediente o cardápio é consultável, mas o backend bloqueia a criação de pedidos. | [PD] | aprovada |
| C-Q16.2 | Sem pedidos agendados na V1. Só pedidos imediatos, dentro do horário aplicável. Pedidos já criados continuam depois do fechamento. | [PD] | aprovada |

### 4.3 Catálogo, preços, promoções e descontos

| ID | Regra | Origem | Estado |
|----|-------|--------|--------|
| VEN-001 | **Comida por peso** (decisões do proprietário em 04/12/2026; não constava da Base nem do pacote de decisões). (a) O produto pode ser vendido **por peso**: tem um preço do quilo, cadastrado em Produtos e cardápio, e as promoções valem sobre ele. (b) **Quem pesa lança**: na balança do balcão, o garçom pelo celular (na mesa ou no Novo pedido) ou o caixa pelo computador digita o **peso em quilos** que a balança mostra (a tara do prato é da balança); o sistema calcula **peso × preço do quilo, arredondado ao centavo mais próximo**. Cada pesagem é um item do pedido, com o peso guardado; até 20 kg por pesagem. (c) O prato pesado **não vai para a cozinha**: não sai na comanda nem aparece na tela da cozinha; pedido só de pratos pesados já entra pronto. (d) Não aparece no cardápio digital do cliente. (e) A ligação direta com a balança fica para depois (seção 8); a marmita continua com preço fixo por tamanho. (f) Ao editar, um produto de preço único pode passar a ser por peso, e o contrário: o preço cadastrado passa a valer por quilo (ou por unidade). Pizza não troca. | [R03] (resposta do proprietário em 04/12/2026) | aprovada; implementada em 04/12/2026 |
| D-02 | Promoções e preços respeitam os canais de venda configurados; catálogo e preços centralizados. | [PT] | aprovada |
| C-10 | Tamanhos são variações com preço; bordas e adicionais têm preço e compatibilidade próprios. Pizza meio a meio: ~~pelo sabor mais caro no tamanho escolhido~~ → ver C-Q13. | [PT] | aprovada com alteração (C-Q13) |
| C-11 | Promoções para qualquer produto ou variação, com desconto percentual ou preço fixo, vigência, dias, horários e canais. | [PT] | aprovada |
| C-03 | Descontos fixos ou percentuais, dados por proprietários ou usuários autorizados, com motivo e auditoria. | [PT] | aprovada |
| C-Q13 | Pizza meio a meio custa o **maior dos preços efetivamente elegíveis** dos dois sabores no tamanho escolhido, incluindo promoções válidas para aquele canal, horário e produto, sem aplicar a mesma promoção duas vezes. Desconto manual posterior é separado, autorizado, com motivo e auditoria. | [PD] | aprovada |
| PRC-001 | Aplica-se primeiro a promoção elegível e depois o desconto manual autorizado (em R$ ou %) sobre o preço promocional efetivamente aplicado, com motivo e auditoria, sem total negativo nem dupla aplicação. Exemplo: preço R$ 60, promoção R$ 50, desconto manual de 10% → R$ 45. | [PD] (REG-DESC-01) | aprovada |
| PRC-002 | Quando duas ou mais promoções automáticas valem para o mesmo item, aplica-se **só a que der o menor preço ao cliente**. Promoções automáticas nunca se somam. | [R01] (P5) | aprovada |
| PRC-004 | **Promoções: quando valem, editar e manter** (decisões do proprietário em 05/12/2026). (a) **Quando vale:** ou **um período de datas** (início e fim opcional), ou **dias da semana** (ex.: toda terça), sem combinar os dois; o horário (ex.: só à noite) continua opcional nos dois casos. (b) **Editar:** quem altera preços muda tudo (nome, desconto, produtos, quando vale, horário, canais), inclusive com a promoção valendo; vale para os itens lançados dali em diante e os pedidos já feitos ficam com o preço de quando foram lançados; a mudança fica na auditoria. (c) **Duplicar** abre o formulário com uma cópia para ajustar. (d) **Encerrar agora** termina a promoção, que fica no histórico; **Excluir** só para rascunho ou promoção que nunca entrou em pedido. (e) No **cardápio digital**, o selo da oferta mostra o **nome da promoção** em vez de só "Promoção". | [R03] (pedido do proprietário em 05/12/2026) | aprovada |
| PRC-005 | **Desconto na hora de receber** (decisões do proprietário em 05/12/2026). O desconto manual (C-03, PRC-001) sai do Novo pedido e da montagem da pizza e passa a ser dado no **Receber pagamento**, na **conta toda** (mesa ou pedido avulso), em **R$ ou %**, sobre os **produtos** (depois das promoções), com **motivo**, por quem tem "Dar desconto em pedido". (a) A **taxa de serviço** é recalculada sobre os produtos com desconto (C-Q12). (b) Vale **enquanto a conta estiver aberta**, mesmo com pagamentos feitos: o total cai e o que já foi pago acima do novo total fica **a devolver** (FIN-016, como na FIN-063). Na mesa, o desconto em % acompanha os itens lançados depois; em R$, fica fixo (até o valor dos produtos). (c) Pode ser **trocado ou tirado** enquanto a conta estiver aberta; quem deu, quando, o motivo e o antes e depois ficam na auditoria. (d) Para os relatórios (faturamento e mais vendidos), o desconto é repartido entre os pedidos e itens da conta, na proporção do valor de cada um. (e) **Frete grátis e desconto na taxa de entrega** continuam no Novo pedido (C-Q04). Os descontos por item já lançados continuam valendo. (f) No **Montar pizza**, o sabor e a outra metade se acham **digitando** (sugestões sem acento e sem maiúsculas). | [R03] (pedido do proprietário em 05/12/2026) | aprovada; implementada em 05/12/2026 |
| PRC-003 | **Detalhes do cálculo de preço** (interpretação da implementação, a confirmar): uma promoção de preço fixo **nunca sobe** o preço (se o fixo for maior que o normal, vale o normal); o percentual é arredondado ao centavo mais próximo; bordas e adicionais **não entram** em promoção e somam por fora; cada pizza leva **no máximo uma borda**; as promoções valem por canal entre salão, balcão, retirada e delivery, e o pedido do cardápio do cliente usa o canal de retirada ou delivery. | [IMPL] (v1.4) | aprovada pelo desenvolvimento; confirmar com o proprietário |
| C-Q16.5 | Sem fidelidade, cashback, pontos ou carteira de créditos promocionais na V1. Mantêm-se o histórico do cliente e as promoções comuns. | [PD] | aprovada |

### 4.4 Estoque e disponibilidade

| ID | Regra | Origem | Estado |
|----|-------|--------|--------|
| EST-001 | **Estoque ligado à venda** (decisões do proprietário em 03/12/2026). (a) **Baixa automática (C-12):** o produto do cardápio com "Baixa automática no estoque" é ligado a um item do estoque e diz quantas unidades cada venda tira (ex.: "Fardo" tira 6 un de "Coca-Cola 2 L"). A baixa acontece quando o pedido vai para preparo (o do cardápio digital, só quando a equipe confirma, ou na hora com a confirmação automática); cancelar item ou pedido, recusar ou transferir devolve ou ajusta só a diferença. Venda pela equipe sem saldo segue, com aviso na linha do tempo do pedido e auditoria; o saldo fica negativo até a contagem (C-Q11). Vale para produto de um sabor só; sem ficha técnica de pizza. (b) **Proteção do cardápio público (C-Q11):** ligada por padrão; produto ligado sem saldo para uma unidade aparece indisponível para o cliente, e o pedido que pede mais do que há é recusado antes de tirar número, com os itens de estoque travados contra dois pedidos pela última unidade. Liga e desliga em Configurações → Estoque e validade, só os proprietários. (c) **Validade (FIN-024):** uma data de referência por item do estoque, posta por quem cuida do estoque; aviso no Início e no Estoque a partir de 3 dias antes (configurável) e depois de vencida; não bloqueia a venda. (d) **Consumo de funcionário (C-Q14):** no Novo pedido de balcão, quem tem "Dar desconto em pedido" escolhe o funcionário (não os proprietários, nem a si mesmo); preço do cardápio, sem taxa de serviço, vai para a cozinha normal e baixa o estoque; o valor vira débito no saldo de adiantamentos dele (FIN-011), descontado no acerto, e quita a conta sem passar pelo caixa; cancelar reduz o débito. | [R03] (resposta do proprietário em 03/12/2026); quem altera a seção de estoque e a lista de funcionários, interpretação da implementação, a confirmar | aprovada; implementada em 03/12/2026 |
| EST-002 | **Produtos no estoque e "Acabou"** (decisões do proprietário em 05/12/2026). (a) No cadastro do produto, ligar a baixa no estoque sem escolher um item **cria o item de estoque com o nome do produto** (1 un por venda), sem passar pela tela de Estoque. (b) No Estoque, **"Trazer produtos do cardápio"** lista os produtos vendidos por unidade (bebidas e itens de revenda) ainda sem controle, para ligar vários de uma vez; pizza e comida por peso ficam de fora (sem ficha técnica na V1). (c) **Disponível** (por produto) é a disponibilidade comercial: desligado, o produto some do cardápio e da mesa e ninguém vende, em canal nenhum; independe do estoque (C-12). A **proteção do cardápio** é automática e só esconde do cardápio digital o produto controlado sem saldo (C-Q11). (d) **"Acabou"** no Novo pedido e na mesa, para quem tem "Ligar e desligar produtos no cardápio": desliga o produto na hora, em todo lugar, e volta pelo mesmo botão ou em Produtos. | [R03] (pedido do proprietário em 05/12/2026) | aprovada |
| EST-003 | **Contagem de estoque às cegas** (D-07). Na contagem de um item, o campo começa vazio e a tela não mostra o saldo do sistema; depois de informar, o sistema mostra a diferença e registra o ajuste como hoje (FIN-021). | [R03] (decisão do proprietário em 08/12/2026, auditoria de usabilidade) | aprovada; implementada em 08/12/2026 |
| C-12 | Disponibilidade comercial independente do saldo de estoque; opção de indisponibilizar automaticamente itens controlados zerados; baixa automática de produtos controlados; venda interna sem saldo permitida com aviso e auditoria; sem baixa de ingredientes por ficha técnica na V1. | [PT] | aprovada; detalhada pela C-Q11 |
| C-Q11 | Tratamento por canal. **Vendas internas** (salão, balcão, delivery lançado pela equipe) podem prosseguir com alerta e auditoria mesmo com estoque insuficiente, sem reativar produto indisponível. **Cardápio público** bloqueia produto controlado sem saldo quando a proteção automática configurável estiver ativa, com validação no backend e tratamento de concorrência. Estoque e disponibilidade comercial são independentes; sem ficha técnica de pizza na V1. | [PD] | aprovada |
| FIN-020 a FIN-027 | Ver 4.7. | [PT] | aprovadas |

### 4.5 Pagamentos, conta, taxa de serviço e gorjeta

| ID | Regra | Origem | Estado |
|----|-------|--------|--------|
| FIN-001 | Cancelamento de pedidos ou itens só por usuários autorizados, com motivo obrigatório e auditoria; pedidos pagos exigem tratamento de estorno ou reembolso; histórico preservado, sem duplicar movimentação. | [PT] | aprovada |
| FIN-002 | Divisão de conta em partes iguais ou por itens; pagamentos mistos e parciais; a comanda só encerra quitada ou com saldo formalmente convertido em recebível autorizado. | [PT] | aprovada; estendida pela FIN-062 |
| FIN-003 | Taxa de serviço opcional, percentual configurável e removível a pedido do cliente; gorjeta espontânea separada dos produtos; registro e prestação de contas, sem distribuição automática a funcionários na V1. | [PT] | aprovada; base de cálculo na C-Q12 |
| C-Q12 | A taxa de serviço é calculada sobre o **subtotal dos produtos líquidos de descontos**, sem a taxa de entrega, e pode ser removida a pedido do cliente. | [PD] | aprovada |
| FIN-068 | **Canais da taxa de serviço.** A taxa de serviço é ligada ou desligada por canal (salão, balcão, retirada, delivery) em Configurações. Padrão inicial: só o salão ligado. O percentual também é configurável. | [R01] (B3) | aprovada |
| PAG-001 | **Detalhes do recebimento** (interpretação da implementação, a confirmar): (a) recebe pagamento quem tem "Criar e editar pedidos" ou "Operar o próprio caixa"; o dinheiro recebido no caixa entra no turno aberto, seja quem for que recebeu, e sem caixa aberto não se recebe em dinheiro no caixa. (b) Registrar o pagamento é a confirmação, inclusive do Pix conferido pela pessoa (FIN-053). (c) Quem lançou desfaz o próprio pagamento enquanto a conta está aberta; nos demais casos, desfazer exige "Cancelar ou recusar pedidos". (d) Tirar a taxa de serviço a pedido do cliente pode ser feito por quem recebe, com motivo. (e) Pedir devolução exige "Cancelar ou recusar pedidos"; confirmar devolução em dinheiro exige "Operar o próprio caixa", porque o dinheiro sai da gaveta. (f) A mesa só fecha quitada, sem pedido aguardando ou em preparo e sem valor a devolver em aberto; pedido pronto é dado como entregue ao fechar. (g) Pagamento igual (mesmo meio e valor) na mesma conta em até 10 minutos pede confirmação (FIN-051). (h) O percentual da taxa de serviço fica guardado na conta quando ela abre; mudar a configuração não altera conta aberta. | [IMPL] (v1.6) | aprovada pelo desenvolvimento; confirmar com o proprietário |
| ENT-001 | **Detalhes do acerto do entregador** (interpretação da implementação, a confirmar): (a) o período do entregador abre sozinho no primeiro despacho; se houver pendência de período anterior, o despacho é recusado até quem faz o acerto iniciar o período com ciência (FIN-057). (b) Em "entreguei e recebi", o entregador informa como o cliente pagou o que faltava: dinheiro ou Pix na conta dele viram pendência dele; cartão na maquininha que levou, não. (c) O repasse do entregador quita primeiro as pendências mais antigas; repasse acima do devido é recusado, porque a sobra é dele (FIN-065). (d) Receber repasse exige "Receber dinheiro dos entregadores"; iniciar e encerrar período, pagar remuneração e fazer ajuste exigem "Fazer acerto com entregadores". (e) A remuneração do período é a taxa calculada das entregas concluídas mais os ajustes com motivo (entrega frustrada, correção); paga em dinheiro, sai do caixa como remuneração do entregador. (f) Pagamento que o entregador já repassou em parte não se desfaz pela tela de pagamento; corrige-se pelo acerto. (g) Encerrar o período exige que não haja entrega na rua. | [IMPL] (v1.7) | aprovada pelo desenvolvimento; confirmar com o proprietário |
| FNC-001 | **Detalhes do financeiro** (interpretação da implementação, a confirmar): (a) contas a pagar e a receber são vistas e operadas por quem tem "Ver financeiro e relatórios"; criar conta financeira, transferir entre contas, ajustar saldo e registrar retirada pessoal são só dos proprietários. (b) **Fiado** ~~só por proprietário enquanto não houver cadastro de clientes com limite (C-Q06)~~ → por proprietários e quem tem "Ver restrições completas de clientes", só para cliente cadastrado (CLI-002, 03/12/2026); vira conta a receber pelo que falta e a mesa fecha. (c) **Saldo calculado** da conta = saldo inicial + transferências, ajustes e retiradas + contas pagas e fiado recebido por ela; na conta marcada como a que recebe o Pix, também o Pix de clientes, o Pix repassado por entregadores e a remuneração e a devolução pagas no Pix. A maquininha entra na etapa 9b. (d) Pagar conta pelo caixa exige "Pagar despesas pelo caixa" e sai da gaveta como despesa. (e) "Registrar despesa" vira conta a pagar, quitada na hora quando já foi paga. (f) Conta recorrente gera o mês seguinte quando é quitada. (g) Conta a pagar só se cancela sem pagamento; com pagamento, desfaz-se o pagamento antes. (h) A lista mostra as contas em aberto, vencidas incluídas, e as quitadas nos últimos 30 dias. | [IMPL] (v1.8) | aprovada pelo desenvolvimento; confirmar com o proprietário |
| FNC-002 | **Maquininha e repasses** (interpretação da implementação, a confirmar): (a) uma conta é marcada como **a da maquininha**: recebe na hora todas as vendas passadas nela (crédito, débito, vale, Pix na maquininha) e o Pix que o entregador repassa por ela; a conciliação tira essas vendas dela e põe o valor creditado na conta escolhida. (b) A **taxa da operadora** é o valor das vendas conciliadas menos o creditado e entra nas despesas do mês pela data do crédito; a taxa configurada serve só para mostrar o valor esperado e não lança nada. (c) Taxa e prazo configurados valem para todos os valores ainda não conciliados, inclusive os vendidos antes da mudança. (d) Venda já conciliada não se desfaz pela tela de pagamento; corrige-se pela devolução. (e) Serviço e gorjeta de um pagamento que ficou com o entregador entram no disponível só quando ele repassou o pagamento inteiro. (f) Repasse de serviço e gorjeta, adiantamento, acerto de adiantamento e taxas da maquininha: só proprietários. Conciliar: quem tem "Ver financeiro e relatórios". (g) Repasse a funcionário, adiantamento e retirada pessoal pelo caixa saem da gaveta como movimentos próprios, fora das despesas do mês. | [IMPL] (v1.9) | aprovada pelo desenvolvimento; confirmar com o proprietário |
| FNC-003 | **Corrigir conta a pagar e despesa** (D-04). Quem pode lançar edita valor, vencimento, fornecedor, descrição e categoria enquanto a conta não estiver paga (nem em parte). Cancelar pede motivo e a conta sai das pendentes e dos totais. Conta paga só se corrige desfazendo o pagamento antes. Tudo fica na auditoria com antes e depois. | [R03] (decisão do proprietário em 08/12/2026, auditoria de usabilidade) | aprovada; implementada em 08/12/2026 |
| COM-001 | **Detalhes de compras e estoque** (interpretação da implementação, a confirmar): (a) cadastrar fornecedor, lançar e conferir compra e mexer no estoque (item novo, mínimo, contagem, perda) são de quem tem acesso total ou do perfil gerente; a compra paga na hora em dinheiro também pode ser lançada por quem paga despesas pelo caixa. (b) A compra com nota cria todas as parcelas da nota como contas a pagar, com as datas do fornecedor (C-Q08); não há escolha de quais parcelas lançar. A mesma NF-e (chave de acesso) não entra duas vezes. (c) A conferência é uma só por compra: o que chegou entra no estoque e a falta vira pendência com o fornecedor, resolvida depois por abatimento, crédito, reembolso ou entrega posterior. Sobra entra no estoque pelo que chegou. (d) O custo de cada unidade é o valor da nota dividido pela quantidade da nota, já convertida pelas unidades por embalagem (FIN-026); o custo médio é ponderado só pelo que entrou (FIN-027). (e) A contagem registra a diferença entre o que o sistema esperava e o que foi contado; o saldo nunca é digitado. (f) Ainda não há baixa automática do estoque pela venda: tudo se ajusta pela contagem. (g) O fornecedor da nota é encontrado pelo CNPJ; sem cadastro, entra na hora. | [IMPL] (v1.10) | aprovada pelo desenvolvimento; confirmar com o proprietário |
| CAR-001 | **Cardápio do cliente e clientes** (interpretação da implementação, a confirmar): (a) o pedido do cardápio é de retirada ou delivery e entra aguardando a confirmação da equipe; a confirmação automática existe, desligada (C-05). Fora do horário, com item indisponível ou dados inválidos, é recusado sem gastar número (C-Q10). (b) Até o cálculo pela rota (etapa 11b), o delivery do cardápio usa uma taxa fixa de exemplo, marcada para a equipe conferir. (c) O cardápio **não mostra** dados de cadastro pelo telefone (FIN-034): o pedido se liga ao cliente com o mesmo telefone, ou cria o cadastro com nome, telefone e endereço. O pedido da equipe com telefone também entra no histórico do cliente. (d) O cliente acompanha o pedido por um código que só o aparelho dele tem, vendo número, etapa e total. (e) Quem atende consulta e cadastra clientes; restrição completa e CPF só com "Ver restrições completas de clientes"; ~~limite e restrição de crédito só pelos proprietários~~ → limite e restrição de crédito pelos proprietários e por quem vê as restrições completas (CLI-001, 03/12/2026). Telefone de outro cliente só avisa. (f) Fiado de cliente cadastrado acima do limite ou com restrição de crédito pede exceção com motivo, registrada na conta a receber; o cadastro não muda (C-Q06, C-Q15). (g) Horários por turno (almoço, noite), por dia da semana e por data especial; turno que passa da meia-noite vale até o fim. | [IMPL] (v1.11) | aprovada pelo desenvolvimento; confirmar com o proprietário |
| CAR-002 | **Apresentação do cardápio do cliente** (pedido do proprietário em 09/12/2026, que deixou a forma a critério do desenvolvimento). (a) Cada produto aparece **uma vez**, com nome, descrição (até duas linhas) e preço; a pizza por tamanho mostra os preços de cada tamanho (hoje **Broto** e **Tradicional**) no mesmo cartão. (b) Item de preço único: botão **+** no cartão e, depois de escolhido, **− quantidade +** ali mesmo; no último, o − vira lixeira e tira o item. (c) Pizza: **Escolher** abre um painel com a foto, a descrição e cada tamanho com − quantidade +; o cartão passa a mostrar quantas estão no carrinho. (d) A foto aparece no mesmo formato em que é enquadrada no cadastro (4:3), sem cortar. (e) No celular, uma coluna; em tela grande, duas. (f) No cadastro de produtos, um produto novo em categoria com "pizza" no nome já vem como **Pizza, por tamanho**, com a explicação de cada tipo. O pedido enviado continua item por tamanho; nada muda para a cozinha. | [R03] (pedido do proprietário em 09/12/2026) | aprovada |
| CAR-003 | **Pizza completa no cardápio do cliente e cadastro mais fácil** (decisões do proprietário em 09/12/2026; detalhes em docs/AUDITORIA_PIZZAS_E_CARDAPIO.md). (a) O cliente monta a pizza num painel: tamanho (obrigatório), inteira ou **meio a meio**, borda, adicionais, **observação** e quantidade, com o valor somado na hora. (b) Meio a meio com **qualquer sabor**, inclusive salgada com doce, nos **dois tamanhos** (Broto e Tradicional), no máximo **dois sabores**; preço pelo C-Q13. Bordas e adicionais oferecidos são os da categoria do primeiro sabor. (c) **Observação em todos os itens** do cardápio do cliente e do QR da mesa, até 200 letras, vai para a cozinha. (d) No cadastro, um formulário só para novo e editar: foto já no cadastro, categoria e "como é vendido" também ao editar, preço por tamanho com "vende neste tamanho" e um resumo do que o cliente poderá escolher. | [R03] (pedido do proprietário em 09/12/2026) | aprovada |
| CAR-004 | **Cardápio do cliente: mais pedidos, categorias, navegação e escolhas por busca** (pedido e decisões do proprietário em 09/12/2026). (a) **Mais pedidos:** os 5 produtos mais vendidos dos **últimos 30 dias**, em **todos os canais** (salão, balcão, retirada e delivery), contando a quantidade vendida menos a cancelada; no meio a meio cada sabor conta metade; pedidos recusados, cancelados ou esperando confirmação não entram; só aparece o que o cliente pode pedir agora. No celular, carrossel para o lado; no tablet e no computador, os 5 lado a lado. (b) **Categorias** com desenho em vez de pílulas, escolhido pelo nome da categoria (pizza salgada, pizza doce, bebidas, refeições, sobremesas, lanches, porções; sem palavra conhecida, a pizza inteira). Desenhos feitos na Dreamina. (c) **Barra de baixo** com Cardápio, Pedidos (em andamento, para acompanhar), Histórico (anteriores, com "Pedir de novo") e Favoritos (coração no produto). Pedidos e favoritos ficam **guardados neste celular**, sem login (FIN-034 mantido); trocando de celular, começa do zero. (d) **Borda e adicionais** por um campo que sugere enquanto digita; o escolhido vira etiqueta com preço e ✕. | [R03] (pedido do proprietário em 09/12/2026) | aprovada |
| FID-001 | **Fidelidade colecionável** (decisões do proprietário em 09/12/2026). (a) **Selo:** cada pedido **concluído** com pelo menos **R$ 40 em produtos** (sem a taxa de entrega), em **qualquer canal**, desde que ligado a um cliente cadastrado pelo telefone (o cardápio e o delivery cadastram sozinhos; no balcão e na mesa, quando o telefone já é de um cliente, FIN-032). O selo conta por **1 ano**. (b) **Sem prêmio** por enquanto: a premiação será definida com os proprietários (pendência 26). (c) **Adesivos:** cada selo revela um **adesivo surpresa** de uma coleção de 12 (sorteado pelo próprio pedido, sempre o mesmo para ele); repetidos contam como repetidas; os adesivos ganhos ficam no álbum. Desenhos feitos na Dreamina. (d) **Troféus:** Primeira fatia (primeiro pedido concluído), Explorador (5 sabores de pizza), Meio a meio mestre (5 pizzas meio a meio) e Fiel da casa (pedidos em 4 semanas seguidas); só medalha, sem bônus. (e) **Onde aparece:** no cardápio, aba Álbum, só no celular que tem a chave de um pedido do cliente (FIN-034 mantido); na ficha do cliente, para quem atende. Tudo é calculado dos pedidos no servidor. | [R03] (pedido do proprietário em 09/12/2026) | aprovada |
| FID-002 | **Fidelidade: mais adesivos, datas comemorativas, favorito e comemoração** (pedido e decisões do proprietário em 09/12/2026; altera FID-001 c). (a) A coleção comum passa de 12 para **24 adesivos** (desenhos na Dreamina). (b) **Datas comemorativas**, cada uma com um adesivo de edição limitada: Carnaval, Páscoa, Dia das Mães, Dia dos Namorados, Festa Junina, Dia da Pizza (10/07), Dia dos Pais, Dia do Cliente (15/09), Dia das Crianças, Natal e Réveillon. O adesivo sai só na **semana da data** (segunda a domingo; o Carnaval, de sábado a terça); passou a semana, só no ano seguinte. Se duas semanas se cruzam (Natal numa segunda), cada dia fica com a data mais perto. (c) Na semana da data, o **primeiro pedido com selo** do cliente ganha o adesivo dela; os seguintes sorteiam um comum. Vale a data em que o pedido foi feito. (d) O desenho de cada data é o **mesmo todo ano**, e o álbum guarda o ano de cada edição (Natal 2026, Natal 2027). No álbum, as datas não ganhas aparecem com cadeado e "Volta em dd/mm"; a da semana, em destaque, com "Liberado até dd/mm". (e) **Adesivo favorito:** o cliente toca num adesivo ganho no álbum e ele aparece no topo do cardápio, ao lado de "Aberto até / Fechado agora"; fica guardado neste celular. (f) **Comemoração** ao abrir o cardápio quando há adesivo ou troféu novo desde a última visita, como no Duolingo: tela escura, o adesivo entra girando, confete, vibração curta, "Adesivo novo!", "Repetida!" ou "Troféu conquistado!", com Continuar e Ver no álbum; uma conquista por vez. Num celular que nunca comemorou, só o adesivo mais novo. Sem animação quando o celular pede menos movimento. | [R03] (pedido do proprietário em 09/12/2026) | aprovada |
| FID-003 | **Cliente lembrado no celular e álbum seguro** (decisões do proprietário em 10/12/2026). (a) Na entrada do cardápio pede-se **só o nome**, uma vez; o **telefone** continua no fechamento do primeiro pedido. Os dois ficam **guardados neste celular**: na volta, o cliente vai direto ao cardápio e o fechamento já vem com o telefone. "Não é fulano?" troca o nome; outro nome apaga o telefone guardado. (b) Os adesivos e troféus já são do **cliente** (calculados no servidor pelo cadastro, achado pelo telefone), não do celular. Num celular novo, o álbum volta inteiro quando o **primeiro pedido** feito nele for aceito; sem login nem código, sem custo (FIN-034 mantido). Entrar com telefone e código por WhatsApp fica para depois (pendência 28). (c) Só **pedido aceito** pelo restaurante libera o álbum no celular: esperando confirmação, recusado ou cancelado não mostram nada, para quem digitou o telefone de outra pessoa não ver o álbum dela. O adesivo favorito, os produtos favoritos e os endereços continuam só no celular. | [R03] (pedido do proprietário em 10/12/2026) | aprovada |
| CAR-005 | **Cardápio pelo turno** (decisão do proprietário em 09/12/2026). O cardápio do cliente prioriza o turno de agora; fechado, o próximo turno. As categorias com algo para pedir no turno vêm primeiro (no almoço as refeições, à noite as pizzas), na ordem cadastrada dentro de cada grupo, e o cardápio abre na primeira. O produto do outro turno **aparece no fim da sua categoria**, apagado e sem poder pedir, com o aviso "Só no almoço, a partir das 11h" ou "Só à noite, a partir das 18h" (altera HOR-001 a); o pedido com ele continua recusado. | [R03] (pedido do proprietário em 09/12/2026) | aprovada |
| CAR-006 | **Número da pizza e borda padrão** (decisões do proprietário em 10/12/2026). (a) Cada pizza tem um **número** (01 a 65 no cardápio noturno), único entre os produtos ativos; o desativado libera o número. Aparece **em tudo**: cardápio do cliente e QR da mesa ("19 · Calabresa"), cadastro, Novo pedido (dá para achar digitando o número), comanda e cozinha. O cardápio segue a ordem dos números; produto sem número vem depois. (b) **Bordas sem número**, na ordem em que foram cadastradas. (c) **Borda padrão:** a borda marcada "Vem marcada" já sai escolhida na pizza das categorias dela; dá para trocar (cobra o preço da outra) ou tirar ("Sem borda", sem desconto). A **Catupiry** é a padrão das **salgadas**, a R$ 0; as **doces** saem sem borda. (d) Bordas por categoria, mesmo preço nos dois tamanhos: salgadas, Catupiry (R$ 0), Cheddar (R$ 7) e Mussarela (R$ 12); doces, Chocolate branco e preto (R$ 10) e Goiabada (R$ 10). (e) Cardápio noturno (lista do proprietário, 10/12/2026): 56 salgadas (01–56) e 9 doces (57–65), cada sabor um produto com os tamanhos **Tradicional** (o "Grande" da lista) e **Broto**, só no turno da noite. As pizzas de teste foram desativadas; os pedidos antigos continuam com elas. | [R03] (pedido do proprietário em 10/12/2026) | aprovada |
| PRM-001 | **Promoções no carrossel do cardápio** (decisões do proprietário em 09/12/2026). (a) Acima da busca, as promoções que valem agora no canal, em **carrossel** quando há mais de uma (passa sozinho a cada 5 segundos e dá para arrastar). (b) Na promoção, **imagem opcional** (horizontal, 2 por 1); sem imagem, aparece no cartão vinho da casa com o nome e o texto. (c) **"Ao tocar, levar para":** o produto da promoção (padrão), outro produto (abre o painel de montar), uma categoria (vai até ela, ex.: feijoadas) ou nada. (d) Tipo novo **"Só divulgação"**: não muda preço, os produtos são opcionais e vale com os mesmos dias, horários, datas e canais das outras promoções (ex.: quarta da feijoada). | [R03] (pedido do proprietário em 09/12/2026) | aprovada |
| FIN-035 | A forma de pagamento escolhida no cardápio é intenção, **não pagamento confirmado**; só a confirmação real por operador autorizado ou integração válida conta; no dinheiro, pergunta-se se precisa de troco e para quanto; impedir duplicidade. | [PT] | aprovada |
| FIN-050 | Pagamentos incorretos não são sobrescritos: faz-se uma reversão administrativa vinculada e um novo lançamento correto, ajustando saldos conforme a realidade, sem criar reembolso ou recebimento fictício; com autorização, motivo, antes e depois e auditoria. | [PT] | aprovada |
| FIN-051 | Identificador único e idempotência para pagamentos; alerta de pagamentos semelhantes, mas permitindo pagamentos legítimos distintos com confirmação; duplicidade verdadeira se corrige por reversão administrativa, e devolução real pela FIN-016; auditoria. | [PT] | aprovada; estendida pela FIN-061 |
| FIN-052 | Pagamentos antecipados, totais ou parciais, e sinais vinculados ao pedido com confirmação real, saldo pendente, meio, data e responsável; mudanças e cancelamentos preservam o histórico e exigem tratamento das diferenças, sem reembolso automático. | [PT] | aprovada (só para pedidos imediatos; C-Q16.2) |
| FIN-061 | Cada pagamento confirmado discrimina, em centavos inteiros, os valores atribuídos a produtos líquidos, taxa de entrega, taxa de serviço e gorjeta; a soma é igual ao valor pago e nenhuma atribuição excede o saldo pendente do componente. Cada parcela tem meio, recebedor real, destino ou custódia, confirmação, identificador e auditoria. Backend transacional e idempotente; pagamentos confirmados não são reescritos. Pix ou dinheiro com o entregador quitam a parcela do cliente quando confirmados, mas não significam entrada no caixa ou conta do restaurante. | [PD] (REG-FIN-061) | aprovada |
| FIN-064 | **Alocação padrão de um pagamento parcial:** o valor pago é distribuído entre os componentes **na proporção do saldo pendente de cada um** no momento do pagamento. O operador pode editar a distribuição antes de confirmar, respeitando a FIN-061. Os centavos são distribuídos pelo método do maior resto, de modo que a soma seja sempre o valor pago. Exemplo: saldo de R$ 100,00 em produtos e R$ 10,00 de serviço; pagamento de R$ 50,00 → R$ 45,45 em produtos e R$ 4,55 em serviço. | [R01] (P1) | aprovada |
| FIN-062 | Produtos, entrega, serviço e gorjetas podem ser divididos entre pessoas ou pagamentos de forma igual, por itens ou flexível, inclusive com taxa de serviço desigual, respeitando o total e o saldo de cada componente. Redistribuição não é desconto; a remoção real da taxa segue a FIN-003. Parcelas não confirmadas podem ser redistribuídas; pagamentos confirmados permanecem imutáveis, com ajustes vinculados. A comanda só encerra quitada ou com conversão formal autorizada em recebível (FIN-005). | [PD] (REG-FIN-062) | aprovada |
| FIN-063 | A taxa de serviço pode ser removida mesmo depois de pagamentos confirmados: recalculam-se total e saldo, preservam-se os pagamentos e composições originais e registram-se ajustes vinculados. Se o pago não exceder o novo total, reduz-se o saldo; se exceder, identifica-se o valor a devolver e registra-se o reembolso só quando efetivo (FIN-016). Recalcula-se a disponibilidade de repasse, sem apagar repasses anteriores; diferenças geram pendência de conferência ou regularização, sem compensação automática. | [PD] (REG-FIN-063) | aprovada; completada pela interpretação I-7 (seção 5.5) |
| FIN-016 | Devoluções pelo mesmo meio ou por outro efetivamente usado, inclusive parciais por item ou valor; o estorno fica pendente até a confirmação da devolução real, com autorização, motivo, auditoria, histórico e proteção contra duplicidade. | [PT] | aprovada |
| C-Q09 | Na V1, só **comprovantes internos não fiscais**, sem emissão integrada de NFC-e; documentos fiscais seguem o fluxo externo aplicável. | [PD] | aprovada (redação integral a conferir) |

### 4.6 Meios de pagamento, recebíveis, fiado e contas financeiras

| ID | Regra | Origem | Estado |
|----|-------|--------|--------|
| FIN-015 | Venda em cartão credita imediatamente a conta financeira **interna**; sem cálculo de taxa da maquininha na V1; conciliação manual dos repasses com confirmação, data, valores e auditoria, **sem lançar novamente o crédito**; distinguir saldo interno de saldo bancário real. | [PT] | aprovada com alteração (FIN-066: taxa opcional) |
| C-Q02 | **(a) Pix pela maquininha do restaurante** é tratado como o cartão (FIN-015): crédito na conta interna da maquininha e conciliação do repasse sem novo crédito. **(b) Vale-refeição e vale-alimentação** são aceitos na V1, passados na maquininha, com o mesmo tratamento do cartão; cada bandeira usada é um meio de pagamento configurável. | (a) [R01] (I-1); (b) [R01] (P3) | aprovada |
| FIN-066 | **Taxa e prazo da operadora são opcionais.** Para cada meio passado na maquininha (crédito, débito, Pix na maquininha, cada bandeira de vale), as Configurações podem ter taxa e prazo de repasse, ambos opcionais. Sem taxa, o recebível esperado é o valor integral da venda. Na conciliação, a diferença entre o esperado e o valor efetivamente creditado é registrada como **despesa de taxa da operadora**, vinculada ao repasse conciliado, sem novo crédito da venda. Sem prazo, o recebível não tem data prevista e não gera alerta de atraso. | [R01] (P3, I-8) | aprovada |
| PAG-002 | **Bandeiras de vale** (C-Q02 b, FIN-066). Bandeiras aceitas: Alelo, Pluxee, Ticket e VR (editáveis em Configurações → Formas de pagamento, só proprietários). No caixa e no salão, quem recebe em vale escolhe a bandeira (obrigatória); o entregador, que recebe na porta, pode deixar sem. Cada bandeira pode ter taxa e prazo próprios na maquininha; bandeira sem taxa própria, ou vale sem bandeira, usa a taxa geral do vale. | [R03] (resposta do proprietário em 03/12/2026) | aprovada; implementada em 03/12/2026 |
| FIN-053 | Pix na V1 é confirmado manualmente por autorizado após conferência; comprovante opcional não confirma sozinho. Distinguem-se Pix direto ao restaurante, Pix pela maquininha do restaurante e Pix na **conta pessoal do entregador**. Pix do cliente ao entregador, após confirmação, quita a parcela do pedido e gera **pendência do entregador**, sem creditar caixa ou conta do restaurante. O repasse posterior do entregador pela maquininha do restaurante é operação **separada**, vinculada à pendência, com meio real, data, valor, responsável e referência; após confirmação reduz ou quita a pendência, **sem criar segunda venda, receita ou pagamento do pedido**. Não compensa automaticamente a remuneração; sem taxas de maquininha na V1 (ver FIN-066); histórico, auditoria e idempotência. | [PT] | aprovada |
| FIN-055 | Pagamentos mistos no delivery, em parcelas de dinheiro, Pix, cartão ou outros, cada uma com recebedor efetivo e destino; só o confirmado reduz o saldo do pedido; parcelas pendentes preservadas; vínculo com pedido, caixa ou conta e acerto do entregador, sem duplicidade e com auditoria. | [PT] | aprovada; estendida pela FIN-061 |
| FIN-004 | Fiado para cliente cadastrado, concedido por proprietários ou autorizados; dívida, vencimento, pagamentos parciais e histórico; não registrar recebimento fictício. | [PT] | aprovada |
| FIN-005 | O saldo da comanda pode ser convertido formalmente em Contas a Receber, permitindo o encerramento operacional sem pagamento fictício; limite de crédito individual; autorização; sem duplicar receita ou recebimento. | [PT] | aprovada |
| FIN-006 | Cobrança e baixa de recebíveis selecionados, pagamentos parciais, alertas de atraso e autorização especial para novo fiado em situação de restrição; sem juros nem multa automáticos na V1. | [PT] | aprovada |
| C-Q06 | Fiado acima do limite individual exige exceção por proprietário ou usuário habilitado, com justificativa, valores anterior e novo, autorizador e auditoria; a exceção não altera o limite cadastrado. Sem autorização, não se converte em Contas a Receber. | [PD] | aprovada |
| C-Q15 | Restrição de crédito ativa bloqueia o fiado mesmo com limite livre. Exceção para uma operação específica, por autorizado, com motivo e auditoria, sem remover a restrição. Se a operação também ultrapassar o limite (C-Q06), a autorização deve cobrir expressamente as duas condições. | [PD] | aprovada |
| FIN-012 | Retiradas pessoais de Valdeci e Vanessa em categoria própria, que não é despesa operacional; origem real no caixa ou numa conta, identificação individual, valor, data, motivo e auditoria; registro único. | [PT] | aprovada |
| FIN-013 | Transferência entre contas financeiras é uma operação, com saída e entrada vinculadas, origem e destino obrigatórios, sem receita nem despesa, auditada e sem duplicidade. | [PT] | aprovada |
| FIN-014 | Saldo inicial por conta e saldo calculado pelas movimentações; sem integração bancária automática na V1; ajustes só autorizados, com justificativa e auditoria; o saldo interno pode divergir do real. | [PT] | aprovada |

### 4.7 Caixa por turno

| ID | Regra | Origem | Estado |
|----|-------|--------|--------|
| FIN-007 | O caixa pode fechar com sobra ou falta, com justificativa (inclusive "causa desconhecida"), auditoria e consulta e reconhecimento posterior pelos proprietários; não bloqueia o próximo turno. | [PT] | aprovada |
| FIN-008 | Sangrias e suprimentos só com permissão, motivo, responsável e auditoria; são movimentos internos de dinheiro, não receita nem despesa. | [PT] | aprovada |
| FIN-009 | Fundo de troco variável, informado a cada abertura; o único caixa físico mantém dinheiro entre turnos, com contagem por quem assume; divergência na abertura exige justificativa e auditoria, sem bloquear. | [PT] | aprovada |
| C-Q07 | A sangria do excedente no fechamento ou na passagem de turno é **opcional** e feita por autorizado, registrando valor, destino, responsável, horário e auditoria. Quem assume conta o dinheiro real e registra o fundo variável; divergências justificadas não bloqueiam a abertura. | [PD] | aprovada |
| CX-001 | **Contagem às cegas e devoluções no caixa** (decisões do proprietário em 05/12/2026). (a) **Às cegas:** quem opera o caixa não vê o dinheiro esperado na gaveta, nem no turno nem ao fechar; também não vê as vendas e os recebimentos automáticos do turno, só o que lança (troco, sangria, despesa) e o fundo que contou. O servidor esconde, não só a tela. Ao fechar, conta (pelo total ou por notas e moedas, como preferir na hora), toca em **Conferir** e só então vê esperado e diferença; pode **contar de novo uma vez**, e a primeira contagem fica guardada no fechamento para os proprietários. Os proprietários veem tudo sempre. (b) **Abertura às cegas:** quem assume conta sem ver quanto o turno anterior deixou; a diferença aparece depois de informar e pede justificativa (FIN-009). (c) **Devoluções no caixa:** o turno mostra as devoluções a fazer ao cliente (FIN-016), com "Confirmar que devolveu", e "Devolver a um cliente", que acha o pedido pelo número e abre a devolução. (d) **Comprovante do fechamento** para imprimir: abertura, entradas e saídas, contado, esperado, diferença e quem fechou. | [R03] (pedido do proprietário em 05/12/2026) | aprovada |
| FIN-010 | Despesa paga no caixa gera um único lançamento financeiro vinculado à saída real; categoria e descrição obrigatórias, comprovante opcional; um limite configurável (inicialmente R$ 150) gera **apenas aviso e auditoria**, sem bloqueio nem autorização extra. O limite vale para **despesas avulsas**; não se aplica ao pagamento de remuneração no acerto do entregador, que tem fluxo e permissão próprios (FIN-043). | [PT]; escopo do limite aceito em [R01] | aprovada |
| FIN-011 | Adiantamentos por funcionário, com valor, data, motivo e responsável, pagos pelo caixa ou por outro meio real; controle de saldo e acerto ou desconto manual; sem folha automática na V1; sem duplicidade e com auditoria. | [PT] | aprovada (termo "vale" trocado por "adiantamento") |
| FUN-001 | **Cadastro do funcionário separado do acesso.** Funcionário é cadastrado mesmo sem usar o sistema (ex.: ajudante de cozinha): perfil e PIN só para quem vai usar. Ficha: nome, apelido, função, admissão e desligamento, celular, CPF (único quando informado), RG, nascimento, endereço, contato de emergência, chave Pix ou conta para pagamento e observações. Com histórico, o funcionário é desligado, nunca apagado. | [R03] (resposta do proprietário em 03/12/2026) | aprovada; implementada em 03/12/2026 |
| FUN-002 | **Salário vira conta a pagar.** Cada funcionário tem o valor de **cada pagamento** e a periodicidade: mensal (um dia do mês), quinzenal (dois dias do mês) ou semanal (um dia da semana). Cada pagamento previsto vira uma conta a pagar com o **valor cheio**, categoria "Funcionários" (a categoria fixa que já existia), vencendo no dia (FIN-017). As contas cobrem de hoje até o fim do mês seguinte; mudar o salário refaz as futuras ainda sem pagamento e o desligamento cancela as posteriores. Adiantamentos e consumos são descontados ao pagar o salário (FUN-004, desde 07/12/2026; antes, acerto à mão). Não é folha automática: o sistema não calcula INSS, FGTS, 13º nem férias, que entram como conta avulsa (seção 7). | [R03] (resposta do proprietário em 03/12/2026); leitura "valor de cada pagamento" da implementação, a confirmar | aprovada; implementada em 03/12/2026 |
| FUN-003 | **Dados pessoais e documentos só com os proprietários.** CPF, RG, nascimento, endereço, contato de emergência, dados de pagamento, salário e documentos anexados (PDF ou foto) são vistos, anexados e baixados só pelos proprietários, também na API; os demais veem nome, função e contato. Cada abertura de documento fica na auditoria. Os arquivos ficam no servidor e entram no backup diário (EST-07). | [R03] (resposta do proprietário em 03/12/2026) | aprovada; implementada em 03/12/2026 |
| FUN-004 | **Pagar o salário com desconto** (decisões do proprietário em 07/12/2026). (a) No Financeiro, a conta de salário tem **"Pagar salário"** no lugar de "Marcar como paga", só para os **proprietários** (os demais continuam com "Marcar como paga"). (b) A janela mostra o salário e **o que o funcionário deve**: cada adiantamento (FIN-011) e cada consumo (C-Q14) ainda não descontado, com data e motivo ou número do pedido, e o total. (c) Escolhe-se **descontar tudo, uma parte (valor digitado) ou nada**; o desconto não passa do que ele deve nem do salário, e abate os débitos **mais antigos primeiro**. (d) O desconto quita parte do salário **sem dinheiro saindo** (entra no pagamento da conta como "descontado") e vira um acerto no saldo do funcionário; o resto do salário sai do caixa ou da conta escolhida, e a conta fica quitada. (e) **O que não foi descontado continua devido** e aparece de novo no próximo pagamento. (f) **Desfazer** o pagamento (só proprietários para a parte descontada) devolve o desconto ao que ele deve; tudo fica na auditoria. | [R03] (pedido do proprietário em 07/12/2026) | aprovada; implementada em 07/12/2026 |
| FOT-001 | **Fotos da equipe e dos produtos** (decisões do proprietário em 04/12/2026). (a) **Funcionário:** cada pessoa põe e troca a própria foto pelo menu do seu nome (câmera do celular ou arquivo); os proprietários também pela ficha em Funcionários, e podem tirar uma foto inadequada. A foto aparece no lugar das iniciais no menu e nas telas internas (lista de Funcionários, escolha do entregador), na tela de entrada para quem está lembrado no aparelho e, **para o cliente, a do entregador**: no acompanhamento do pedido pelo cardápio e no aviso de saída pelo WhatsApp (quando ligado). (b) **Produto:** uma foto por produto, posta por quem edita produtos; aparece no cardápio digital (cartão e produto aberto), na lista de Produtos e nos botões do Novo pedido; sem foto, tudo continua como antes. (c) **Tamanho:** o aparelho reduz a foto antes de enviar e mostra o corte, com ajuste de enquadramento: quadrado para a equipe, 4:3 para produto. Só JPG, PNG ou WebP, conferidos pelo conteúdo. A foto fica num endereço sorteado, que não dá para adivinhar, porque precisa abrir sem login (cardápio, tela de entrada, WhatsApp). Pôr, trocar e tirar foto fica na auditoria. | [R03] (pedido do proprietário em 04/12/2026) | aprovada |
| FOT-002 | **Foto colada, por link e dica da proporção** (pedido do proprietário em 10/12/2026). (a) A janela da foto mostra a **proporção ideal**: produto deitada 4:3 (ex.: 1200 × 900), pessoa quadrada 1:1 (ex.: 800 × 800), promoção 2:1 (ex.: 1600 × 800); outro formato também serve, porque a pessoa enquadra antes de salvar. (b) Além do arquivo e da câmera, dá para **colar** uma imagem copiada (Ctrl+V ou o botão "Colar imagem copiada") e trazer **por link**. (c) O link é baixado pelo **servidor** (o navegador é bloqueado pela maioria dos sites), só com sessão, só de endereço público (nada da rede interna), até 3 redirecionamentos, 10 s e 9 MB, e só JPG, PNG ou WebP de verdade; a imagem volta para o aparelho enquadrar e reduzir, como um arquivo escolhido. | [R03] (pedido do proprietário em 10/12/2026) | aprovada |
| FIN-067 | **Lançamento posterior a uma queda de internet.** Pedidos e pagamentos anotados em papel são lançados informando o **horário real** em que ocorreram e ficam marcados como "lançado depois", com quem lançou e quando na auditoria. Vale só para o turno ainda aberto: o horário informado não pode ser futuro nem anterior à abertura do turno. Se o turno já fechou, o lançamento entra no turno atual com referência ao original, e a diferença do fechamento anterior segue a FIN-007. | [R01] (A4.1) | aprovada |
| C-Q14 | **Consumo de funcionário.** A refeição do turno **não é registrada** no sistema. O consumo além dela (por exemplo, pizza para levar) é **venda pelo preço do cardápio**, lançada como débito do funcionário e descontada no acerto dele pelo mesmo controle de saldo da FIN-011; esse consumo **baixa o estoque** dos produtos controlados. Aceita-se que o estoque dos itens das refeições do turno diverja do sistema até a próxima contagem (FIN-021). Lança-se no Novo pedido de balcão ("Consumo de funcionário") ou pelo atalho **"Registrar consumo"** na aba Adiantamentos do funcionário, que abre o Novo pedido já com ele (07/12/2026); o desconto é feito ao pagar o salário (FUN-004). | [R01] (P4) | aprovada; implementada em 03/12/2026 (EST-001 d) |

### 4.8 Entregas e acerto do entregador

| ID | Regra | Origem | Estado |
|----|-------|--------|--------|
| ENT-002 | **Fundo de troco, endereço e comprovante** (decisões do proprietário em 03/12/2026). (a) **Fundo de troco (FIN-049):** sai da gaveta do caixa aberto, entregue por quem tem "Fazer acerto com entregadores", e volta no acerto, recebido por quem tem "Receber dinheiro dos entregadores". Os dois são movimentos internos da gaveta (nem receita, nem despesa, nem remuneração). Devolver mais do que está com ele é recusado; o que não volta continua com o entregador, como pendência dele, e encerrar o período assim exige justificativa. Entregar o fundo abre o período, como o despacho (FIN-057). (b) **Mudança de endereço (FIN-039):** quem cria pedidos muda o endereço do delivery até a entrega; a taxa é recalculada pela rota (à mão, com motivo, se a rota falhar ou ficar fora da área); o desconto na entrega continua, até a taxa nova; se o cliente já pagou, a diferença fica a cobrar ou a devolver na conta; a remuneração segue a taxa calculada nova. Com o pedido pronto ou na rua, a mudança fica destacada (FIN-038). O endereço novo fica salvo no cliente. (c) **Comprovante de acerto (FIN-046):** o período (aberto ou encerrado) com entregas, remuneração, ajustes, repasses, fundo de troco e pendente, na tela e impresso na bobina; quem faz o acerto vê os de todos, o entregador vê os dele no celular. | [R03] (resposta do proprietário em 03/12/2026) | aprovada; implementada em 03/12/2026 |
| EST-02 | Taxa de entrega calculada pela distância rodoviária (Google Maps): valor-base até 3 km e adicional por km excedente, arredondado para cima; se o cálculo falhar, valor manual autorizado com motivo e auditoria (FIN-040). **A fórmula se mantém, sem tabela de faixas**; valor-base, valor por km, origem e distância máxima são editados pelos proprietários em Configurações. | [PT]; fórmula confirmada em [R01] (B1.1) | aprovada; parâmetros na seção 6 |
| FIN-033 | Vários endereços por cliente, com rótulo e preferido; o pedido de delivery preserva cópia do endereço confirmado; selecionar ou adicionar endereço e confirmar os dados antes do despacho; taxa por distância. | [PT] | aprovada |
| FIN-039 | Mudança de endereço recalcula a taxa pela distância rodoviária, cobra ou devolve a diferença, atualiza a remuneração da entrega quando cabível e preserva valores históricos e acertos. | [PT] | aprovada |
| FIN-040 | Se o cálculo de rota falhar, usuário autorizado pode informar a taxa manualmente, identificada como manual, com motivo e auditoria. A taxa manual **vale como taxa calculada** também para a remuneração (C-Q04). | [PT]; efeito na remuneração aceito em [R01] (I-2) | aprovada |
| FIN-041 | Tentativa frustrada, ausência, recusa ou retorno não cancelam o pedido automaticamente; o retorno de mercadoria e valores é confirmado por autorizado; o acerto considera só valores reais e a taxa devida conforme a situação. | [PT] | aprovada |
| FIN-042 | Em entrega frustrada, usuário autorizado decide a remuneração do entregador, independentemente da taxa do cliente; registra-se quem suporta o custo, sem movimento fictício. | [PT] | aprovada |
| ENT-003 | **Entrega que não deu certo** (decisões do proprietário em 07/12/2026; detalha a FIN-041 e a FIN-042). Quem tem "Criar e editar pedidos" registra, no quadro de pedidos (Mais opções) e na tela de Entregas; o entregador avisa por telefone. (a) **Voltou sem entregar** (cliente não encontrado, não atendeu, recusou, endereço errado ou outro motivo): o pedido volta para **Pronto**, sem entregador, com o motivo na linha do tempo; nada é cancelado sozinho, e dali ele sai de novo, o cliente retira ou se cancela. Quem registra decide **quanto o entregador recebe pela viagem** (vem com a taxa da entrega, pode mudar ou zerar), que entra como ajuste no acerto dele. (b) **Trocar o entregador** com o pedido na rua (moto quebrou, pneu, acidente): o pedido continua Em entrega com o novo entregador; a remuneração da entrega e o dinheiro recebido ficam com **quem concluir**, e o primeiro recebe o que for decidido na hora (pode ser zero), como ajuste. (c) **Nova saída** depois de uma tentativa: pergunta se cobra **nova taxa de entrega** do cliente (padrão: não; vem com a taxa calculada, pode mudar); a nova taxa soma na conta do pedido e no faturamento, mas **não** na remuneração, que segue a taxa calculada de quem entregar. Quem arca com a viagem perdida fica registrado assim: com nova taxa, o cliente; sem ela, o restaurante. Tudo fica na auditoria. | [R03] (pedido do proprietário em 07/12/2026) | aprovada; implementada em 07/12/2026 |
| ENT-004 | **Problema na entrega** (D-03). O entregador **não** registra pelo celular que não conseguiu entregar; ele liga para o restaurante, e quem cria pedidos registra a volta (ENT-003). | [R03] (decisão do proprietário em 08/12/2026, auditoria de usabilidade) | aprovada |
| FIN-047 | ~~Entregador recebe integralmente a taxa de entrega **cobrada** nas entregas concluídas~~ → recebe a **taxa calculada pela regra normal da rota** (C-Q04), com exceções em falhas e ajustes autorizados; regra geral para todos; mudanças futuras não retroagem; alterações auditadas. | [PT]; alteração aceita em [R01] (S-1) | aprovada com alteração (C-Q04) |
| C-Q04 | Quando há desconto, promoção ou frete grátis, o entregador recebe a **remuneração calculada pela regra normal da rota, antes do desconto comercial**, e o restaurante assume a diferença. Registram-se taxa calculada, desconto, taxa cobrada, remuneração e autorizador, sem compensação automática. | [PD] | aprovada; parâmetros na seção 6 |
| FIN-043 | Acerto por entregador e período, com entregas e pendências, valores efetivamente arrecadados e devolvidos e taxas; devolver dinheiro e pagar remuneração são operações distintas; compensação só explícita; permissão e auditoria. | [PT] | aprovada |
| FIN-044 | Liquidações parciais de acertos; pendências individualizadas e vinculadas; a conferência operacional pode encerrar com saldo pendente justificado e auditado, sem marcar quitação integral. | [PT] | aprovada |
| FIN-045 | Acertos confirmados são imutáveis; correção por ajustes vinculados, com recálculo de saldo e movimentação financeira só com dinheiro efetivo; permissão, motivo, antes e depois e auditoria. | [PT] | aprovada |
| FIN-046 | Comprovantes de acerto detalhados para consultar, imprimir ou gerar: período, entregas, recebidos, devoluções, taxas, ajustes, liquidações e pendências; histórico imutável; proprietários e autorizados veem todos, o entregador só os próprios. | [PT] | aprovada |
| FIN-048 | Registra-se tudo o que o entregador efetivamente recebeu do cliente, incluindo a taxa, **sem descontar automaticamente a remuneração**: dinheiro entregue, troco real e líquido; diferencia-se dinheiro, Pix, cartão e outros, e o recebedor efetivo; vínculo ao pedido e ao acerto. | [PT] | aprovada; ver FIN-065 |
| FIN-065 | **Gorjeta ou troco deixado diretamente com o entregador** (por exemplo, "pode ficar com o troco") pertence ao entregador e **fica fora do sistema**: não entra no caixa, no controle de gorjetas nem nos repasses. No acerto, o restaurante cobra exatamente o valor dos pedidos; uma sobra em mãos do entregador não gera diferença nem alerta, e só a falta gera pendência (FIN-056). Gorjetas pagas ao restaurante (Pix na conta da casa, cartão, dinheiro no caixa) seguem a FIN-003 e a FIN-059. | [R01] (P2) | aprovada |
| FIN-049 | Fundo de troco individual variável do entregador; entrega e devolução são movimentos internos, não receita, despesa nem remuneração; confere-se utilização, devolução e diferenças, com pendências e auditoria. | [PT] | aprovada |
| FIN-054 | Repasses parciais do Pix recebido na conta pessoal do entregador reduzem só os valores confirmados; as diferenças por entregador e pedido continuam pendentes, com regularização posterior vinculada, autorizada e auditada, sem recebimentos fictícios nem compensação automática com a remuneração. | [PT] | aprovada |
| FIN-056 | Divergências de acerto exigem valor esperado, conferido, diferença, pessoa, período, responsável, classificação e justificativa; a pendência se mantém; regulariza-se por devolução real, correção administrativa ou ajuste autorizado, sem movimento fictício; a conferência operacional pode fechar sem quitação; só autorizado aprova ajustes, tudo auditado. | [PT] | aprovada |
| C-Q16.3 | O período de trabalho do entregador é **independente do turno do caixa**: passar ou fechar o caixa não encerra o período do entregador, e encerrar o período não significa quitação financeira. | [PD] | aprovada |
| FIN-057 | O entregador pode iniciar um novo período com pendências financeiras anteriores **só depois de alerta obrigatório e ciência registrada por autorizado**; as pendências continuam ligadas aos períodos originais, sem compensação, transferência, quitação ou reconhecimento definitivo de dívida contestada. | [PD] | aprovada (estava pausada no pacote de transferência) |

### 4.9 Classificação gerencial e repasses a funcionários

| ID | Regra | Origem | Estado |
|----|-------|--------|--------|
| FIN-058 | **Faturamento gerencial principal** = produtos líquidos de descontos + taxa de entrega efetivamente cobrada, reconhecido na **conclusão efetiva do pedido**. **Recebimentos** são reconhecidos na confirmação real de cada pagamento, inclusive antecipados e parciais. A remuneração do entregador é **despesa operacional** separada. Taxa de serviço e gorjetas são **controles separados**, fora do faturamento principal. Recebimentos efetivos, pendências e repasses permanecem discriminados. Tratamento fiscal, contábil e trabalhista exige validação profissional. | [PD] (REG-FIN-058 + C-Q01) | aprovada |
| C-Q01 | Incorporada à FIN-058. | [PD] | incorporada em FIN-058 |
| FIN-059 | Na V1, repasses de taxa de serviço e gorjetas a funcionários são **manuais** e registrados só depois do pagamento real, sem distribuição ou obrigação automática. Identificam funcionário, valor e composição por origem, conta ou caixa de saída, meio, data e hora, responsável, permissão e auditoria. Duplicidades são impedidas; correções são vinculadas, sem apagar histórico. Não alteram o faturamento original nem criam despesa ou pagamento fictício. | [PD] (REG-FIN-059) | aprovada |
| FIN-060 | Repasses superiores aos valores **efetivamente recebidos e ainda não repassados** são bloqueados, separadamente para taxa de serviço e gorjeta, com validação atômica no backend, concorrência e idempotência; valores só cobrados não estão disponíveis. Distingue-se o saldo disponível da categoria do dinheiro efetivamente sob custódia do restaurante: **só conta como disponível o valor que está sob guarda do restaurante**; Pix na conta pessoal do entregador ou dinheiro ainda com ele não liberam repasse até chegarem ao restaurante (FIN-053). Correções na origem, auditadas, sem créditos fictícios. | [PD] (REG-FIN-060); custódia aceita em [R01] (I-6) | aprovada |

### 4.10 Compras, fornecedores, estoque e contas a pagar

| ID | Regra | Origem | Estado |
|----|-------|--------|--------|
| FIN-017 | Contas vencidas continuam no total a pagar e aparecem destacadas; pagamentos parciais e histórico; recorrentes geram vencimentos futuros; evitar duplicidade. | [PT] | aprovada |
| C-Q08 | **Parcelas:** valores iguais, e a última parcela ajusta os centavos para a soma bater com o total; vencimentos no mesmo dia do mês (no último dia do mês quando o dia não existir); sem ajuste para dia útil na V1; datas sempre editáveis; em compras com nota fiscal, valem as datas do fornecedor. | [R01] (I-4) | aprovada |
| FIN-018 | Compras vinculadas a estoque e a Contas a Pagar; parcelas por vencimento e saldo; entrada em estoque só após a conferência da quantidade realmente recebida, inclusive parcial; compra, recebimento e pagamento separados. | [PT] | aprovada |
| C-Q05 | **Falta no recebimento de compra:** a conta a pagar permanece pelo valor da nota; a falta conferida vira **pendência com o fornecedor**, tratada por abatimento, crédito ou reembolso conforme a FIN-019 e corrigida por operação vinculada (FIN-028). O estoque entra só pela quantidade recebida (FIN-018). | [R01] (I-3) | aprovada |
| FIN-019 | Devolução a fornecedor vinculada à compra, com estoque ajustado pela movimentação física real; tratamento financeiro por abatimento, crédito ou reembolso, sem duplicar; motivo, permissão, auditoria e histórico. | [PT] | aprovada |
| FIN-020 | Perdas, quebras e vencimentos ajustam o estoque com motivo, quantidade, autorização e auditoria; sem lançamento financeiro fictício. | [PT] | aprovada |
| FIN-021 | Inventário total ou parcial, com contagem por pessoas habilitadas e ajuste só por permissão específica; esperado, contado, diferença, responsáveis, datas, justificativa e auditoria; sem ajuste duplicado nem movimento financeiro fictício. | [PT] | aprovada |
| FIN-022 | Estoque mínimo por produto controlado; alertas e sugestão de compra, sem pedido automático; disponibilidade comercial independente do saldo. | [PT] | aprovada |
| FIN-023 | Controle de validade na V1 sem lotes nem quantidades por validade; alertas e restrições respeitam essa limitação. | [PT] | aprovada; especificada pela FIN-024 |
| FIN-024 | Uma data de validade de referência, manual, por produto, sem lotes; alerta interno com antecedência configurável, opção de bloqueio comercial conforme configuração e auditoria de exceções; não inferir unidades vencidas. | [PT] | aprovada |
| FIN-025 | Um único saldo de estoque por produto no estabelecimento, sem localizações; mover entre depósito e atendimento não é transferência de estoque; ajustes auditados, sem receita ou despesa fictícia. | [PT] | aprovada |
| FIN-026 | Compras por embalagem convertidas à unidade-base só após o recebimento conferido, com fator por apresentação de compra; frações só se a unidade-base permitir; estoque único e auditoria. | [PT] | aprovada |
| FIN-027 | Custo médio ponderado só sobre o estoque realmente recebido; margem bruta estimada só para itens controlados com custo conhecido, não para ingredientes de pizza por ficha técnica na V1. | [PT] | aprovada |
| FIN-028 | Compra recebida não é sobrescrita; correção por operação vinculada, afetando estoque, custo e Contas a Pagar só quando pertinente; permissão, justificativa e auditoria, sem duplicidade. | [PT] | aprovada |
| FIN-029 | Compra sem recebimento pode ser cancelada; com recebimento parcial ou total, exige devolução ou ajuste real; cancelam-se só obrigações não pagas; valores pagos exigem crédito ou reembolso; histórico, autorização, motivo e auditoria. | [PT] | aprovada |
| FIN-030 | Fornecedor exige nome ou razão social; CPF/CNPJ, contatos, endereço e observações opcionais; CPF/CNPJ único quando informado; alerta de nomes parecidos; com histórico, só inativar; alterações auditadas. | [PT] | aprovada |
| FIN-031 | Condição padrão opcional por fornecedor, editável na compra; histórico de preço por produto, fornecedor, data e unidade de compra, com comparação; sem módulo de cotação automática na V1. | [PT] | aprovada |

### 4.11 Clientes e cardápio digital

| ID | Regra | Origem | Estado |
|----|-------|--------|--------|
| CLI-001 | **Cliente no atendimento.** (a) No Novo pedido de delivery, o telefone acha o cliente: preenche o nome e oferece os endereços salvos. Telefone sem cadastro (com DDD) **vira cadastro** ao enviar, com nome, telefone e endereço; endereço novo de cliente já cadastrado é guardado nele ("Casa" se for o primeiro, "Outro" nos demais). (b) **Frete grátis ou desconto na taxa de entrega**, com motivo, para quem tem "Dar desconto em pedido"; a remuneração do entregador segue a taxa calculada (C-Q04). (c) **Editar cliente** pela tela (nome, telefone, preferências, observações); restrição e orientação ao atendente só com "Ver restrições completas de clientes". (d) **Limite do fiado e restrição de crédito** (C-Q06, C-Q15) pelos proprietários e por quem vê as restrições completas. | [R03] (resposta do proprietário em 03/12/2026) | aprovada; implementada em 03/12/2026 |
| CLI-002 | **Fiado só para cliente cadastrado** (FIN-004), escolhido na tela do pagamento (busca ou cadastro na hora); por proprietários e por quem tem "Ver restrições completas de clientes". Acima do limite ou com restrição de crédito, só com motivo da exceção (C-Q06, C-Q15). Substitui o fiado por nome digitado. | [R03] (resposta do proprietário em 03/12/2026) | aprovada; implementada em 03/12/2026 |
| CLI-003 | **Cliente bloqueado** (decisões do proprietário em 04/12/2026). Só os **proprietários** bloqueiam e desbloqueiam, com motivo obrigatório; data, autor e motivo ficam no cadastro e na auditoria. O bloqueio é diferente da restrição de crédito: vale para **pedidos novos**. (a) **Cardápio digital:** pedido de telefone bloqueado não entra; o cliente vê só "Não conseguimos receber seu pedido pelo cardápio. Ligue para o restaurante.", sem dizer que foi bloqueado. (b) **Equipe:** no Novo pedido, o telefone do cliente bloqueado mostra o aviso com o motivo e o envio fica travado; um proprietário pode liberar **só aquele pedido**, com motivo, que fica na linha do tempo e na auditoria. (c) O que já existe continua: pedido em andamento segue normal e o fiado em aberto continua a receber; fiado novo não é dado a cliente bloqueado. | [R03] (pedido do proprietário em 04/12/2026) | aprovada |
| CLI-004 | **Endereço com CEP** (decisões do proprietário em 04/12/2026). No cardápio do cliente, no Novo pedido da equipe e no cadastro de clientes, o endereço é preenchido em campos: **CEP** (opcional), **rua**, **número** (aceita "S/N"), complemento, **bairro**, cidade e ponto de referência; rua, número e bairro são obrigatórios. Ao digitar o CEP, rua, bairro e cidade vêm sozinhos (ViaCEP, com o BrasilAPI de reserva, consultados pelo servidor); em cidade de CEP único, vem só a cidade e a pessoa digita a rua. O sistema monta um endereço padronizado (rua, número, complemento, bairro, cidade/UF, CEP), que é o que vai para o cálculo da rota quando a chave do Google chegar; o ponto de referência acompanha o endereço para o entregador, mas não entra no cálculo. Os endereços já salvos continuam valendo. **Taxa:** como hoje até o Google (fixa no cardápio, informada pela equipe). **Cidades atendidas** ficam na configuração da entrega: endereço de outra cidade não é aceito no cardápio ("Não entregamos nessa cidade") e, na equipe, só segue com a taxa e o motivo, como o fora da área (INT-001). Sem cidade configurada, não há controle por cidade. | [R03] (pedido do proprietário em 04/12/2026) | aprovada |
| CLI-005 | **Endereços com nome** (decisões do proprietário em 04/12/2026). Cada endereço tem um nome (Casa, Trabalho ou outro escrito pela pessoa). (a) **Equipe, no Novo pedido:** o delivery mostra os endereços salvos do cliente para escolher com um toque, com **Editar** e **Novo endereço**; os campos só abrem nessas ações. Editar ou apagar um endereço salvo muda o **cadastro do cliente** e já vale para o pedido. Cliente novo recebe o endereço com o nome escolhido ao enviar o pedido. (b) **Cardápio do cliente:** os endereços com nome ficam salvos **no próprio celular** de quem pede, que escolhe, edita ou apaga na próxima vez; o cardápio continua sem mostrar endereço nenhum só pelo telefone (FIN-034). O restaurante guarda o endereço no cadastro, com o nome, como antes. | [R03] (pedido do proprietário em 04/12/2026) | aprovada |
| MES-001 | **QR Code na mesa** (decisões do proprietário em 05/12/2026). Cada mesa tem um **QR fixo** com um código secreto, impresso uma vez em Configurações → Mesas; um proprietário pode **trocar o código** de uma mesa (o QR antigo para de funcionar) se a foto vazar. Ao escanear, o cliente abre o **cardápio da mesa**, sem conta, senha, telefone nem endereço, e pode: (a) **Pedir itens:** o pedido vai para a comanda daquela mesa (abre a comanda se a mesa estiver livre, D-10) e **fica aguardando a confirmação da equipe** (C-05); só depois de confirmado sai a comanda na Celark (INT-003) e vai para preparo; recusado, o cliente vê o aviso na tela da mesa. Valem horários, produtos indisponíveis, promoções e proteção do estoque como no cardápio digital (HOR-001, C-Q11, PRC-002). (b) **Chamar o garçom** e (c) **Pedir a conta:** um toque, que avisa a equipe. (d) **Ver a conta:** os itens já lançados na comanda (por qualquer um), a taxa de serviço e o total, já descontado o que foi pago. (e) **Simular a divisão:** por número de pessoas ou marcando o que cada um consumiu; é só uma conta para o cliente e não muda o recebimento no caixa. **Avisos:** pedido da mesa, chamado e pedido de conta chegam a **todos os garçons e ao caixa** (quem tem "Criar e editar pedidos" ou "Operar o próprio caixa"), em qualquer tela do sistema, no celular ou no computador, com **som** (cada aparelho pode silenciar); o primeiro que toca em **"Vou lá"** (ou confirma o pedido) assume e o aviso some para os outros; quem tenta depois vê quem já foi. Confirmar segue "Criar e editar pedidos" e recusar segue "Cancelar ou recusar pedidos" (PED-001). O pedido fica na linha do tempo do pedido ("Pelo QR da mesa"); o chamado guarda quem atendeu e quando, na auditoria. **Proteções:** a mesa aberta só por um pedido do QR que foi recusado volta a ficar livre; com 5 pedidos do QR esperando na mesma mesa, o próximo pede para aguardar o garçom; o pedido do QR só entra na conta depois de confirmado. Pagar pelo celular fica para depois (seção 8, item 24). | [R03] (pedido do proprietário em 05/12/2026) | aprovada |
| MES-002 | **Mesa pediu a conta, pelo garçom** (D-05 e D-06). (a) O botão "Mesa pediu a conta" do garçom marca a mesa como "pediu a conta" (amarelo no mapa), avisa o caixa e imprime a pré-conta na Celark; receber continua com quem tem a permissão de receber pagamento. (b) Na mesa aberta e no mapa, o garçom vê o total dos itens e o total com a taxa de serviço (ex.: "R$ 146,50 + serviço = R$ 161,15"). | [R03] (decisão do proprietário em 08/12/2026, auditoria de usabilidade) | aprovada; implementada em 08/12/2026 |
| AVI-001 | **Avisos à equipe, na tela e com som** (decisões do proprietário em 08/12/2026). (a) **Pedido novo do cardápio digital** esperando confirmação: avisa quem confirma pedidos (caixa e atendimento), em qualquer tela do sistema. O aviso fica fixo e o som repete a cada 30 segundos até a pessoa tocar em "Vi"; some para todos quando o pedido é confirmado ou recusado. (b) **Pedido pronto**: na mesa, avisa o garçom que lançou o pedido; no balcão e na retirada, quem opera o caixa; no delivery, quem despacha as entregas. Toca uma vez e some da tela em 15 segundos (fica no sino de avisos). (c) **Mesa pediu a conta** (pelo garçom, MES-002, ou pelo QR, MES-001): avisa o caixa; fixo, com o som repetindo a cada 30 segundos até "Vi"; some para todos quando a conta é recebida ou a mesa volta a pedir. (d) **Entregador**: não recebe aviso de entrega nova; vê em Minhas entregas. (e) Continuam os avisos que já existem: chamado do garçom e pedido pelo QR da mesa (MES-001) e a campainha da cozinha. (f) Na tela: número no sino e no menu e a contagem no título da aba; o som liga e desliga em cada aparelho. (g) **Com o celular bloqueado ou o navegador fechado**: o sistema vira aplicativo instalável, com as notificações do celular, **antes da virada**; cada pessoa aceita as notificações no próprio aparelho, e no iPhone só funciona com o atalho na tela inicial. (h) Nos computadores do caixa e da cozinha, a tela fica sempre acesa enquanto o sistema estiver aberto. | [R03] (decisão do proprietário em 08/12/2026) | aprovada; (a) a (f) e (h) implementados em 08/12/2026 (o "Vi" vale para o aparelho de quem tocou; pedido do QR sem quem lançou avisa os garçons; o que já esperava ao abrir a tela começa recolhido num botão com o número, para não cobrir os botões da página); (g) implementado em 08/12/2026: aplicativo instalável e notificações do celular para os mesmos avisos, mais chamados e pedidos do QR da mesa; cada pessoa ativa no menu dela ("Notificações neste aparelho"), com "Enviar um teste"; ao trocar de pessoa, o aparelho passa a receber as de quem entrou |
| AVI-002 | **Limpar e lembrar mais tarde no sino** (decisões do proprietário em 10/12/2026). (a) Cada aviso de "Precisa de atenção" no sino tem **Limpar** (visto) e **Lembrar mais tarde** (relógio), e há **Limpar tudo**. (b) **Limpo** some até aparecer **algo novo** nele (outra conta vencida, outro item com estoque baixo, outro pedido esperando); se um item do aviso for resolvido, ele continua escondido. (c) **Lembrar mais tarde**: a pessoa escolhe **1 hora, 3 horas ou amanhã às 8h**; volta na hora, ou antes se aparecer algo novo. (d) Vale **para a pessoa**, em todos os aparelhos dela (guardado no servidor); cada pessoa tem os seus. (e) Só o **sino** e o número dele escondem; o painel do Início continua mostrando tudo o que precisa de atenção. Embaixo da lista, "N avisos escondidos" com **Mostrar de novo**; limpar ou adiar tem "Desfazer". | [R03] (pedido do proprietário em 10/12/2026) | aprovada |
| AVI-003 | **Um som para cada aviso** (pedido do proprietário em 10/12/2026). (a) Com o sistema aberto, cada tipo tem o seu toque, feito pelo navegador: **pedido novo** (cardápio ou QR), campainha de balcão (ding-dong); **mesa pediu a conta**, "tchilin" de caixa registradora; **chamou o garçom**, dois toques iguais (plim-plim); **pizza pronta**, um toque de sininho. (b) Pedido novo, conta e garçom repetem a cada 30 s enquanto houver algum esperando, com o som do mais urgente (garçom, depois conta, depois pedido); o pronto toca uma vez. (c) Com o celular **bloqueado**, o som é o do aparelho (o navegador não deixa escolher); muda a **vibração** de cada tipo. (d) No menu da pessoa, "Sons dos avisos" com **Ouvir** em cada um. O botão que liga e desliga o som continua valendo para todos. | [R03] (pedido do proprietário em 10/12/2026) | aprovada |
| AVI-004 | **Pedido lançado pelo garçom avisa o caixa** (decisão do proprietário em 10/12/2026; complementa AVI-001). Pedido de **mesa** lançado por outra pessoa da equipe pelo Novo pedido (que vai direto para a cozinha) avisa **quem é do caixa**: "Mesa 2: pedido #1008 lançado por João", com **um toque** (o som de pedido novo) e sem repetir; some da tela sozinho como o "pronto" e fica no sino. Quem lançou não recebe o próprio aviso. Só com o sistema aberto: não vai para o celular bloqueado. | [R03] (pedido do proprietário em 10/12/2026) | aprovada |
| FIN-032 | Cliente exige só o nome; telefone, CPF, endereço e observações opcionais conforme a operação; CPF único se informado; alerta de telefone repetido; com histórico não se exclui definitivamente, mas pode-se inativar conforme a LGPD. | [PT] | aprovada |
| FIN-034 | Cardápio digital sem conta nem senha; coletam-se dados mínimos conforme entrega ou retirada; a consulta por telefone não pode expor nem reutilizar dados de terceiro sem confirmação segura. | [PT] | aprovada |
| FIN-036 | O cliente solicita cancelamento pelo cardápio, mas só autorizado efetiva; pedidos não iniciados podem ser cancelados, etapas avançadas exigem avaliação específica; motivo e auditoria; pedido pago exige estorno ou reembolso vinculado, sem duplicidade. | [PT] | aprovada |
| FIN-037 | Usuário autorizado pode alterar pedido confirmado em qualquer etapa, inclusive despachado, **sem avaliação prévia obrigatória da etapa**; histórico e recálculo de preços, descontos e saldo, com cobrança complementar ou estorno, e auditoria. Alteração é diferente de cancelamento (C-Q03). | [PT] | aprovada |
| FIN-038 | Alteração de pedido despachado sincroniza e destaca a mudança para o entregador; nova preparação, retirada ou endereço gera pendência operacional, sem bloquear; auditoria de antes e depois, responsável, data e hora, notificações e efeitos financeiros. | [PT] | aprovada |

### 4.11a Integrações (etapa 11b)

| ID | Regra | Fonte | Situação |
|----|-------|-------|----------|
| INT-001 | **Taxa de entrega à mão.** Com o cálculo pela rota funcionando, a taxa é sempre a calculada (FIN-040 mantida: a manual só vale quando o cálculo falha, com o motivo registrado). Endereço acima da distância máxima é recusado no cardápio do cliente; a **equipe pode liberar**, informando a taxa e o motivo. | [R03] | aprovada |
| INT-002 | **Avisos pelo WhatsApp** (D-13), só para quem aceitou no cardápio: pedido confirmado, pedido alterado (a cada alteração), pronto para retirar, saiu para entrega, recusado ou cancelado (com o motivo). Cada aviso tem histórico: enviado, falhou (depois de 3 tentativas) ou não enviado por integração desligada. | [R03] | aprovada |
| INT-003 | **Comandas na Celark do caixa.** A cozinha não tem impressora: a comanda sai na Celark do caixa e é levada à cozinha. Saem sozinhas: pedido novo (o do cardápio, depois de confirmado), itens acrescentados, itens cancelados e mudança de mesa, estes dois só quando a cozinha já tinha recebido o pedido. O cupom não fiscal do cliente sai só quando alguém pede. | [R03] | aprovada |

### 4.11b Painel e relatórios (etapa 12)

| ID | Regra | Fonte | Situação |
|----|-------|-------|----------|
| REL-001 | **Quando a venda entra no faturamento** (FIN-058): mesa, quando a conta da mesa fecha; balcão e retirada, quando o cliente retira; delivery, quando é entregue. Cancelamento depois disso reduz o faturamento **no dia do cancelamento**, sem mudar o dia original (confirma a leitura da seção 5.7). | [R03] | aprovada |
| REL-002 | **Almoço e noite** pelos turnos configurados, conforme o **horário em que o pedido foi feito**; o dia continua sendo o da conclusão. O que cai fora dos turnos aparece como "fora do horário". | [R03] | aprovada |
| REL-003 | **Despesas do resultado gerencial** pelo mês de **vencimento** das contas (pagas ou não), mais as despesas do caixa, a remuneração dos entregadores e a taxa da operadora, pela data em que ocorreram. Resultado gerencial não é lucro contábil. | [R03] | aprovada |
| REL-004 | **Quem vê o quê no Início:** sem "Ver financeiro e relatórios", só o operacional (caixa, pedidos em andamento, entregas, avisos); faturamento, despesas, contas e saldos só com a permissão. A regra vale também na API. | [R03] | aprovada |
| REL-005 | **Relatórios da V1:** vendas do período (por dia ou semana, almoço e noite, canal, recebimentos por meio, produtos mais vendidos, comparação com o período anterior, planilha), caixa por turno, entregadores e serviço e gorjeta. | [R03] | aprovada |
| REL-006 | **Projeção do painel:** soma dos saldos calculados de todas as contas, com o último saldo informado do extrato ao lado (FIN-014). As contas vencidas entram no total a pagar (FIN-017). | [R03] | aprovada |

### 4.12 Decisões da Base (DEC-1 a DEC-16) e divergências D-01 a D-15

Quando a coluna "Resolvida por" cita outro ID, a regra vigente é a daquele ID.

| Item da Base | Resolvida por | Estado |
|--------------|---------------|--------|
| DEC-1 / D-01: painel inclui conta vencida? | FIN-017 (vencidas no total, destacadas) | superada por FIN-017 |
| DEC-2 / D-02: promoção vale em quais canais? | D-02 + C-11 (cada promoção define seus canais) | superada por C-11 |
| DEC-3 / D-03: barra do atendente | D-03 (menu por permissão) | superada por D-03 |
| DEC-4 / D-04: aba Perfil do entregador | D-04 (pelo avatar) | superada por D-04 |
| DEC-5 / D-05: perfil Cozinha | D-05 | superada por D-05 |
| DEC-6 / D-06: quem acessa Configurações | D-06 | superada por D-06 |
| DEC-7 / D-07: gerente e Financeiro | C-09 (permissão específica) | superada por C-09 |
| DEC-8 / D-09: telas iniciais | C-06 para atendente e garçom; caixa → Caixa do turno e entregador → Minhas entregas, como no design | superada por C-06 |
| DEC-9 / D-13: WhatsApp | D-13 | superada por D-13 |
| DEC-10 / D-11: código de acesso | D-11 | superada por D-11 |
| DEC-11 / C-01: taxa de entrega | EST-02 + FIN-039/040/047 + C-Q04 | superada; parâmetros na seção 6 |
| DEC-12: Playwright | Aprovada | aprovada |
| DEC-13: início do backend | Autorizado pelo proprietário em 02/12/2026, pela fundação local (EST-04) | aprovada |
| DEC-14 / D-15: lista única de produtos | D-02 (catálogo central) + C-10 (variações) | superada por D-02 |
| DEC-15: o adiantamento sai do caixa? | FIN-011 (pago pelo caixa ou por outro meio real, com movimento) | superada por FIN-011 |
| DEC-16: pagamento em dinheiro entra no caixa? | FIN-048, FIN-053, FIN-055, FIN-061 (seção 5.2) | superada; regra derivada |
| D-08, D-10, D-14: dados divergentes entre telas | D-08 e D-10 (fonte única de pedidos e comandas; a ocupação das mesas vem das comandas abertas) | superada |
| D-12: número fixo no cardápio | D-12 + C-Q10 | superada |
| C-04: painel não reflete a operação | FIN-058 (definições) | superada |
| C-08: um caixa e um operador fixos | EST-01 (caixa único) + FIN-009 (quem assume conta) | superada |

---

## 5. Regras consolidadas por tema

Esta seção não cria regras: mostra como as regras da seção 4 se combinam nos pontos em que a leitura isolada pode levar a erro.

### 5.1 Ordem de cálculo do valor de um pedido

1. Preço da variação (C-10) no canal do pedido (D-02).
2. Promoção automática: só a de menor preço quando houver mais de uma (PRC-002). Meio a meio: maior preço elegível dos dois sabores, já com promoção (C-Q13).
3. Bordas e adicionais, com preço próprio (C-10).
4. Desconto manual autorizado sobre o preço já promocional (PRC-001, C-03), sem total negativo.
5. **Subtotal de produtos líquidos** = soma dos itens depois dos passos 1 a 4, sem itens cancelados (C-Q03).
6. Taxa de entrega cobrada (EST-02, com o desconto comercial, se houver; C-Q04).
7. Taxa de serviço = percentual × subtotal de produtos líquidos (C-Q12), quando ligada para o canal do pedido (FIN-068) e não removida (FIN-003).
8. Gorjeta espontânea paga ao restaurante (FIN-003).
9. **Total da conta** = 5 + 6 + 7 + 8.

### 5.2 Para onde vai o dinheiro de cada pagamento (DEC-16 derivada)

| Meio e recebedor | Ao confirmar | Entra no restaurante quando |
|------------------|--------------|-----------------------------|
| Dinheiro recebido no caixa | Quita a parcela; lança entrada no caixa aberto | Na confirmação |
| Dinheiro recebido pelo entregador | Quita a parcela; gera pendência do entregador | Quando ele devolve no acerto (FIN-043), com entrada no caixa |
| Pix direto na conta do restaurante | Quita a parcela; lança entrada na conta | Na confirmação manual (FIN-053) |
| Pix na conta pessoal do entregador | Quita a parcela; gera pendência do entregador; **não** credita o restaurante | Quando ele repassa (FIN-053, FIN-054) |
| Cartão, Pix na maquininha ou vale | Quita a parcela; credita a conta interna da maquininha e cria o recebível de repasse | Na conciliação do repasse, sem novo crédito; a diferença vira taxa da operadora (FIN-015, FIN-066) |
| Fiado | Não é pagamento: o saldo vira recebível (FIN-005) | Quando o cliente paga o recebível |

Nunca há dois lançamentos do mesmo dinheiro (invariante 1). O protótipo mostrava "Pix e cartão entraram no caixa do turno", o que é incorreto: o caixa físico só recebe dinheiro.

### 5.3 Pagamento parcial, divisão e remoção da taxa de serviço

- Cada pagamento é atribuído aos componentes (FIN-061). Por padrão, a atribuição é proporcional ao saldo pendente (FIN-064); o operador pode editar e dividir livremente (FIN-062).
- O saldo de cada componente nunca fica negativo por atribuição. Quando a remoção da taxa de serviço (FIN-063) deixa o valor pago acima do novo total, o excedente é **valor a devolver**, e o reembolso só é registrado quando a devolução é efetiva (FIN-016).
- A comanda só encerra quitada ou com o saldo convertido formalmente em recebível (FIN-002, FIN-005, FIN-062).

### 5.4 Remuneração do entregador

- Base: **taxa calculada** pela rota (EST-02, FIN-047 alterada, C-Q04), ou a taxa manual quando o cálculo falhou (FIN-040).
- Desconto ou frete grátis para o cliente não reduz a remuneração; o restaurante assume a diferença (C-Q04).
- Exceções: entrega frustrada (FIN-042) e ajustes autorizados.
- Mudança de endereço recalcula a taxa e, quando cabível, a remuneração (FIN-039).
- O pagamento da remuneração é operação separada da devolução de dinheiro (FIN-043); nenhum cálculo os compensa automaticamente (FIN-048, FIN-053).
- Gorjeta deixada com o entregador é dele e não entra no acerto (FIN-065).

### 5.5 Repasse de taxa de serviço e gorjeta a funcionários

- **Disponível para repasse**, por categoria (serviço e gorjeta) = valores atribuídos à categoria em pagamentos confirmados **e sob guarda do restaurante** − repasses já feitos (FIN-060, FIN-061).
- Exemplo: se o pagamento de R$ 50 da seção 4.5 foi em Pix na conta pessoal do entregador, os R$ 4,55 de serviço só ficam disponíveis depois do repasse do entregador ao restaurante.
- **Taxa removida depois de repassada (FIN-063, interpretação I-7):** o saldo disponível da categoria pode ficar **negativo**; ele aparece para os proprietários como pendência de conferência; novos repasses da categoria ficam bloqueados enquanto o saldo for negativo (FIN-060); **nenhuma ação automática** recai sobre o funcionário. A forma de regularização é decidida manualmente, caso a caso, e deve ser validada por profissional trabalhista.

### 5.6 Caixa, entregador e períodos

- O turno do caixa (EST-01, FIN-007, FIN-009, C-Q07) e o período do entregador (C-Q16.3) são independentes. Fechar o caixa não fecha nem quita o período do entregador.
- Pendências do entregador são guardadas **por evento**, ligadas a entregador, pedido e período de origem (FIN-044, FIN-054, FIN-057).
- Iniciar novo período com pendências antigas exige alerta e ciência registrada de autorizado (FIN-057); não há bloqueio automático nem compensação.

### 5.7 Faturamento, recebimento e resultado (FIN-058)

| Indicador | Composição | Momento |
|-----------|-----------|---------|
| Faturamento principal | Produtos líquidos + taxa de entrega cobrada | Conclusão do pedido (servido, retirado ou entregue) |
| Cancelamento depois da conclusão | Reduz o faturamento | Na data do cancelamento, sem reescrever o período original |
| Recebimentos | Pagamentos confirmados, por meio e recebedor | Confirmação de cada pagamento |
| Taxa de serviço e gorjetas | Controle separado: cobrado, recebido, repassado, disponível | — |
| Remuneração de entregadores | Despesa operacional | Quando devida |
| Taxa da operadora | Despesa | Na conciliação (FIN-066) |
| Movimentos internos e retiradas pessoais | Fora de receita e de despesa operacional | — |

> O tratamento do cancelamento depois da conclusão e a definição de "conclusão" por tipo de pedido são leituras técnicas da FIN-058 apresentadas na reconciliação de 01/12/2026.

---

## 6. Parâmetros operacionais

São **dados**, não decisões: o sistema tem de permitir configurá-los, e nenhum valor abaixo pode ser fixado no código. Onde o protótipo tem um valor de exemplo, ele **não** é o valor aprovado.

| Parâmetro | Regra | Valor | Valor do protótipo (não aprovado) |
|-----------|-------|-------|-----------------------------------|
| Valor-base da entrega (até 3 km) | EST-02 | **a informar** | R$ 8 fixo; faixas de 2 km |
| Adicional por km excedente | EST-02 | **a informar** | — |
| Endereço de origem das rotas | EST-02 | **a informar** | — |
| Distância máxima ou área atendida | EST-02 | **a informar** | "acima de 8 km não entrega" |
| Percentual da taxa de serviço | FIN-003 | **a informar** (10% de exemplo no sistema, editável) | — |
| Canais com taxa de serviço | FIN-068 | só salão (padrão aprovado) | — |
| Contas financeiras e saldos iniciais | FIN-014 | **a informar** | — |
| Conta de destino de cada meio de pagamento | FIN-015, FIN-053 | **a informar** | — |
| Bandeiras de vale aceitas; taxa e prazo por meio (opcionais) | C-Q02, FIN-066, PAG-002 | Alelo, Pluxee, Ticket e VR (03/12/2026); taxas **a informar** | — |
| Limite de aviso para despesa no caixa | FIN-010 | R$ 150 (valor inicial aprovado) | — |
| Horários semanais por turno e calendário especial | C-Q16.1 | **a informar** (exemplo no sistema: almoço 11h às 15h e noite 18h às 23h30, fechado às segundas; editável em Configurações) | horários do design |
| Confirmação automática de pedidos do cardápio | C-05 | manual (padrão aprovado) | — |
| Proteção automática de estoque no cardápio público | C-Q11, EST-001 | **ligada** (03/12/2026); editável em Configurações | — |
| Dados do restaurante (CNPJ, endereço, domínio do cardápio) | — | **a informar** | — |
| Categorias de produtos, despesas e retiradas | FIN-010, FIN-012 | **a informar** | categorias do design |
| Antecedência do alerta de validade | FIN-024, EST-001 | **3 dias** (03/12/2026); editável em Configurações | — |
| Bloqueio comercial por validade | FIN-024, EST-001 | **sem bloqueio**, só aviso (03/12/2026) | — |
| Atraso para alerta de recebível | FIN-006, FIN-066 | **a informar** | — |
| Estoque mínimo por produto | FIN-022 | **a informar** | — |
| Limite de crédito por cliente | FIN-005 | **a informar** | — |
| Fatores de embalagem por apresentação | FIN-026 | **a informar** | — |
| Tempo para alerta de atraso na cozinha | — | 12 min (03/12/2026), editável em Configurações → Salão e cozinha | 12 min |
| Erros de PIN seguidos antes do bloqueio | D-11 | 5 (valor inicial técnico) | — |
| Duração do bloqueio por PIN errado | D-11 | 15 min (valor inicial técnico); um proprietário libera antes redefinindo o PIN | — |
| Duração máxima de uma sessão | D-11 | 12 h, um turno (valor inicial técnico) | — |
| Modelos de mensagem do WhatsApp | D-13 | **a informar** | — |

**Quem configura e quando.** Os parâmetros acima são preenchidos pelos proprietários em Configurações, na virada; contas financeiras e saldos iniciais só fazem sentido na data da virada. Os cadastros iniciais (produtos, variações, bordas e adicionais; clientes e fornecedores opcionais) são feitos direto nas telas, sem importação, porque não existe planilha nem sistema anterior ([R01], B7). Durante o desenvolvimento usam-se valores e pessoas de exemplo.

## 7. Fora do escopo da V1

| Tema | Origem |
|------|--------|
| Emissão integrada de NFC-e | C-Q09 |
| Pedidos agendados e encomendas com data futura | C-Q16.2 |
| Fidelidade, cashback, pontos e carteira de créditos | C-Q16.5 |
| Chatbot e pedidos pela conversa do WhatsApp | D-13 |
| Portal automatizado de LGPD | C-Q16.4 |
| Integração bancária automática | FIN-014 |
| Juros e multa automáticos | FIN-006 |
| Distribuição automática de taxa de serviço e gorjeta; folha automática (cálculo de INSS, FGTS, 13º e férias; o salário entra como conta a pagar, FUN-002) | FIN-003, FIN-011, FIN-059, FUN-002 |
| Ficha técnica com baixa de ingredientes | C-12, FIN-027 |
| Lotes e validade por quantidade | FIN-023, FIN-024 |
| Localizações de estoque | FIN-025 |
| Cotação automática de compras | FIN-031 |
| Ajuste de vencimento para dia útil | C-Q08 |
| Confirmação automática de Pix | FIN-053 |
| Internet de reserva e servidor local | EST-05 |
| Importação de cadastros | Seção 6 (B7) |
| Escala e folga de entregadores e funcionários | [R02] (antigo item 15 da seção 8) |
| Cupons promocionais com código; só valem as promoções automáticas (PRC-002) | [R02] (antigo item 16 da seção 8) |

## 8. Itens em aberto

Esta lista é mantida a cada versão: um item só sai daqui quando for decidido ou entregue, e a saída fica registrada no changelog.

Os números dos itens não mudam entre versões; um item resolvido some da lista, e o número dele não é reutilizado.

### 8.1 Bloqueia o início da implementação

Nenhum item. O backend foi autorizado em 02/12/2026 (DEC-13).

### 8.2 Necessário antes da homologação ou da virada

| # | Item | Responsável | Quando | Situação |
|---|------|-------------|--------|----------|
| 2 | **Domínio:** `restaurantepizzaria2corações.com` (técnico: `xn--restaurantepizzaria2coraes-fkc60b.com`), DNS na Hostinger. Em 08/12/2026, por decisão do proprietário, o endereço principal e o `www` passaram a apontar para a VPS (registros A → 79.182.161.40, CDN da Hostinger desligado), e o sistema antigo saiu do ar nesse endereço. O e-mail do domínio (MX, SPF, DKIM, DMARC) continua na Hostinger, sem mudança. Certificado HTTPS da Let's Encrypt, renovado sozinho. A hospedagem antiga na Hostinger pode ser cancelada quando o proprietário quiser | Proprietário | — | Resolvido em 08/12/2026 |
| 3 | **Acesso à VPS.** Em 08/12/2026 o proprietário contratou uma **VPS na BorkCloud** (não na Hostinger): Ubuntu 24.04, 4 vCPU, 5,8 GB de memória, 64 GB de disco, vazia. Isso resolve o plano compartilhado da Hostinger, que não servia. No mesmo dia: acesso por SSH com chave a partir da máquina do desenvolvimento e entrada por senha desligada (a senha só vale no console do painel). Recomendado trocar a senha do root, que apareceu às claras no terminal. Falta o apontamento do domínio para a VPS (item 2) | Proprietário | Agora, para começar a etapa 13 | Em andamento: acesso pronto, falta o domínio |
| 4 | **Conta Google Cloud com faturamento**, para o cálculo de rota (EST-02). Sem ela, vale a taxa manual (FIN-040) | Proprietário, com passo a passo do desenvolvimento | Antes do módulo de entregas ir ao ar | Pendente |
| 5 | **WhatsApp oficial:** número dedicado e conta Meta Business verificada (D-13), e os seis modelos de mensagem aprovados (dc_confirmado, dc_alterado, dc_pronto, dc_saiu, dc_recusado, dc_cancelado). A aprovação pode levar semanas | Proprietário | Começar cedo; não bloqueia o resto | Pendente |
| 6 | **Teste de impressão** na Celark do caixa (EST-09) | Proprietário, com o desenvolvimento | Antes da homologação | Pendente |
| 7 | **Aparelhos:** tablets e celulares que serão usados, e qual computador do caixa fica ligado à Celark com a tela da impressora aberta. A forma de a cozinha receber os pedidos foi decidida (INT-003) | Proprietário | Antes da homologação | Pendente |
| 9 | **Data da virada.** O uso em paralelo já foi decidido (EST-08) | Proprietário | Antes da virada | Pendente |
| 10 | **CNPJ e endereço** para os comprovantes não fiscais | Proprietário | Antes da virada | Pendente |
| 11 | **Parâmetros da seção 6** (taxa de entrega, percentual da taxa de serviço, contas, bandeiras, horários, categorias, alertas) | Proprietários, em Configurações | Na virada | Pendente; não bloqueia o desenvolvimento |
| 12 | **Cadastro da equipe e dos produtos** nas telas | Proprietários | Antes da virada | Pendente |
| 17 | **Uso do PDV Elgin (POSGo M10 Pro)** que o restaurante já tem. Uma ideia é usá-lo para liberar os entregadores, mas ainda não está decidido. Antes de decidir, conferir no aparelho o sistema, o navegador e a impressora embutida | Proprietário | Antes da homologação; não bloqueia o desenvolvimento | Em aberto |
| 18 | **Confirmar as interpretações da implementação** PRC-003 (preço), PED-001 (cancelar e transferir), PAG-001 (receber pagamento), ENT-001 (acerto do entregador), FNC-001 (financeiro), FNC-002 (maquininha e repasses), COM-001 (compras e estoque), CAR-001 (cardápio e clientes) e, na EST-001, quem altera a seção de estoque (só proprietários) e quem aparece na lista do consumo (todos menos os proprietários). Valem como estão até a resposta | Proprietário | Antes da homologação | Pendente |
| 19 | **Acesso pela rede do restaurante (EST-10) no servidor:** na VPS, ligar `CONFIAR_PROXY=true` atrás do proxy HTTPS; no restaurante, marcar o computador do caixa em Configurações → Acesso, conferir se o Wi-Fi pega no salão todo, testar um garçom entrando pelo Wi-Fi e pelo 4G, e só então ligar a regra. Conferir também se a internet do restaurante usa endereço compartilhado pela operadora (CGNAT), o que faria outros clientes dela parecerem "de dentro" | Proprietário, com o desenvolvimento | Na homologação | Pendente |
| 20 | **Confirmar a leitura da FUN-002:** com pagamento quinzenal ou semanal, o valor cadastrado é o de **cada** pagamento (ex.: quinzena de R$ 800 gera duas contas de R$ 800 no mês) | Proprietário | Antes de cadastrar os salários | Pendente |
| 21 | **Retenção dos documentos de funcionários desligados** (LGPD): por quanto tempo guardar e quando apagar; conferir com o contador | Proprietário, com o contador | Antes da virada | Pendente; até lá, nada é apagado |
| 25 | **Decisões da auditoria de usabilidade** (`docs/AUDITORIA_USABILIDADE.md`, seção 4): falta só a D-09, relatório de controle (cancelamentos, descontos, devoluções e itens tirados, por pessoa) na V1. As D-01 a D-08 foram decididas em 08/12/2026 (EST-12, PED-004, PED-005, EST-003, FNC-003, ENT-004 e MES-002) | Proprietário | Antes da homologação | Pendente |
| 26 | **Prêmio da fidelidade** (FID-001): se haverá prêmio, quantos selos valem e qual o prêmio (ex.: pizza Tradicional), a definir com Vanessa e Valdeci. Enquanto isso, selos e adesivos são só colecionáveis | Proprietários | Depois da virada | Pendente |
| 27 | **Borda de catupiry padrão:** todas as pizzas vêm com borda de catupiry por padrão; falta definir como fica no sistema (já incluída no preço, opção "sem borda", troca por outra borda com diferença) | Proprietários | Antes da virada | ~~Pendente~~ Resolvida em 10/12/2026 (CAR-006 c): Catupiry vem marcada nas salgadas, R$ 0, dá para trocar ou tirar |
| 28 | **Entrar com telefone e código por WhatsApp** (FID-003 b): ver o álbum num celular novo antes do primeiro pedido exige confirmar o telefone por código; precisa escolher e contratar o serviço de envio (custo por mensagem) | Proprietários | Depois da virada | Pendente |
| 29 | **Pizzas de escolha** (CAR-006 e): como funcionam "10 · A Sua Escolha" (até 5 ingredientes: quais), "52 · X Tudo" e a escolha do queijo na "48 · Camarão" (mussarela ou catupiry). Por enquanto, o cliente escreve na observação | Proprietários | Antes da virada | Pendente |
| 30 | **Promoção fixa de R$ 35** (lista do cardápio noturno): segunda a quinta, menos feriados, só delivery e retirada, das 18h à 0h, nas pizzas 03, 13, 19, 20, 22, 36, 38, 39, 41 e 53. Falta ajustar o módulo de promoções (feriados) e confirmar o tamanho (Tradicional?) e se vale no meio a meio | Proprietários | Antes da virada | Pendente |

### 8.3 Não bloqueiam a V1

| # | Item | Natureza | Efeito enquanto não houver decisão |
|---|------|----------|-------------------------------------|
| 13 | Texto original integral de FIN-001 a FIN-056 e de C-Q09, C-Q10, C-Q12, C-Q16.1, C-Q16.3 e C-Q16.5 | Fonte documental | Valem os resumos; podem refinar critérios de aceite |
| 14 | Validação fiscal, contábil e trabalhista da FIN-058, da FIN-059 e da regularização da FIN-063 | Profissional externo | Relatórios são gerenciais, não oficiais |
| 22 | **Ligação com a balança** (VEN-001 e): ler o peso direto da balança do balcão (modelo e conexão a informar) em vez de digitar | Proprietário | Quando a equipe pedir | Pendente |
| 23 | **Foto do entregador no WhatsApp** (FOT-001): o aviso de saída só leva a foto com o endereço público do servidor configurado (`URL_PUBLICA`, ex.: `https://…/api`) e com o modelo `dc_saiu` aprovado na Meta **com cabeçalho de imagem**. Sem isso, o aviso sai só com o texto; no acompanhamento pelo cardápio a foto já aparece | Proprietário, com o desenvolvimento | Ao ligar o WhatsApp (etapa 13) | Pendente |
| 24 | **Pagar a conta pelo celular na mesa** (MES-001): Pix ou cartão pelo QR da mesa, com baixa automática na comanda | Proprietário e integração de pagamento | O cliente vê e pede a conta pelo QR; o pagamento continua com a equipe |

---

## 9. Protótipo: comportamentos superados

O frontend atual foi feito a partir do design, antes destas decisões. Os comportamentos abaixo **contrariam** este documento. Eles não são apagados do histórico; serão corrigidos quando a implementação for autorizada. As linhas citadas referem-se ao commit `22a5db9`.

### 9.1 Código

| Comportamento do protótipo | Onde | Regra vigente |
|----------------------------|------|---------------|
| ~~Fundo de troco fixo de R$ 200; "movimento a retirar" = tudo acima disso~~ (corrigido em 02/12/2026: fundo contado na abertura e sangria opcional no fechamento) | `frontend/src/domain/caixa.ts:14,36` | FIN-009, C-Q07 |
| ~~"Desfazer" apaga o último movimento do caixa~~ (corrigido em 02/12/2026: desfazer lança a reversão vinculada) | `frontend/src/services/mock/caixa.ts:17-19` | FIN-050, invariante 9 |
| ~~Taxa de entrega fixa de R$ 8 e remuneração = entregas × R$ 8~~ (corrigido em 02/12/2026: taxa informada no pedido e remuneração pela taxa calculada; cálculo pela rota na etapa 11) | `frontend/src/domain/entregas.ts:3,43` | EST-02, FIN-047, C-Q04 |
| ~~Acerto bloqueado enquanto houver pendência; recebe tudo ou nada~~ (corrigido em 02/12/2026: repasse parcial, pendência por pedido e remuneração paga à parte) | `frontend/src/domain/entregas.ts:48-53`; `frontend/src/services/mock/entregas.ts:22-31` | FIN-044, FIN-057, C-Q16.3 |
| ~~"Pix, já pago" sem confirmação~~ (corrigido em 02/12/2026: o pagamento é registrado e o Pix com o entregador vira pendência) | `frontend/src/domain/entregas.ts:29` | FIN-035, FIN-053 |
| Uma única forma de pagamento por entrega | `frontend/src/domain/entregas.ts:24` | FIN-055, FIN-061 |
| Entregador padrão "Diego" no Quadro | `frontend/src/domain/pedidos.ts:86` | C-07 |
| Número do pedido gerado no navegador | `frontend/src/services/mock/pedidos.ts:10` | D-12, C-Q10 |
| Acrescentar itens reabre pedido concluído | `frontend/src/services/mock/pedidos.ts:54-60` | D-10 (novo pedido na comanda) |
| ~~Receber pagamento não lança nada no caixa~~ (corrigido em 02/12/2026: dinheiro no caixa entra no turno aberto) | `frontend/src/services/mock/pedidos.ts:61-64` | Seção 5.2 |
| ~~Mensagem "entraram no caixa do turno", incluindo Pix e cartão~~ (corrigido em 02/12/2026: só o dinheiro no caixa entra na gaveta) | `frontend/src/features/pedidos/ReceberPagamentoPage.tsx:85` | Seção 5.2 |
| ~~`Payment` sem identificador, recebedor, destino nem componentes~~ (corrigido em 02/12/2026: pagamento com chave, destino e composição no backend) | `frontend/src/domain/pagamento.ts:13-17` | FIN-051, FIN-061 |
| ~~Pagamento prévio fixo no componente~~ (corrigido em 02/12/2026: com a API, os pagamentos vêm do servidor; o simulado mantém o exemplo do design) | `frontend/src/features/pedidos/ReceberPagamentoPage.tsx:22` | FIN-052 |
| ~~"Marcar como paga" sobrescreve o valor da conta~~ (corrigido em 02/12/2026: pagamento parcial registrado à parte e desfeito por reversão) | `frontend/src/services/mock/financeiro.ts:21-23`; `frontend/src/features/financeiro/FinanceiroPage.tsx:330` | FIN-017 |
| Cartão listado como conta a receber | `frontend/src/mocks/financeiro.ts:23-24` | FIN-015 |
| ~~"Informar saldo" sobrescreve o saldo calculado~~ (corrigido em 02/12/2026: o informado fica ao lado do calculado) | `frontend/src/services/mock/financeiro.ts:50-52` | FIN-014 |
| ~~Configurações com "fundo fixo" do caixa e despesa acima do limite "só proprietários registram"~~ (corrigido em 03/12/2026: fundo contado na abertura; o limite só avisa) | — | FIN-009, FIN-010 |
| ~~Dados do restaurante e taxa de entrega editados nas Configurações não eram gravados no servidor~~ (corrigido em 03/12/2026) | — | EST-02, CFG-001 |
| ~~Total de contas a pagar do painel exclui as vencidas~~ (corrigido em 03/12/2026: REL-006) | `frontend/src/domain/painel.ts:142-143` | FIN-017 |
| Cardápio abre com os dados de uma cliente real do design | `frontend/src/domain/cardapio.ts:27` | FIN-034 |
| Cadastro de cliente exige telefone | `frontend/src/features/cadastros/ClienteForm.tsx:21` | FIN-032 |
| Interruptores de disponibilidade separados em Estoque e Produtos | `frontend/src/services/mock/estoque.ts:20`; `frontend/src/services/mock/produtos.ts` | C-12, C-Q11 |
| Título "A pizzaria está aberta" fixo; bloqueio só por produto | `frontend/src/features/cardapio/CardapioClientePage.tsx:100,158` | C-05, C-Q16.1 |
| Interruptor "confirmar pedidos do cardápio" sem efeito | `frontend/src/services/mock/pedidos.ts:36` | C-05 |
| ~~Permissões por perfil, não por pessoa; menu não segue as permissões~~ (corrigido em 02/12/2026: tela por pessoa; menu, abas e rotas pelo perfil **e** pelas permissões da pessoa, `domain/user.ts`) | — | C-06, D-05, D-06, C-09 |
| ~~Perfil "Cozinha" na tela de Permissões~~ (corrigido em 02/12/2026: atendente com `coz_preparo`) | — | D-05 |
| Qualquer PIN de 4 dígitos entra (só no modo demonstração; com `dev:api` o PIN é conferido no backend) | `frontend/src/services/mock/auth.ts` | D-11 |
| ~~Rótulo "Até R$ 150,00 por saída" sugere teto~~ (corrigido em 02/12/2026) | — | FIN-010 (só aviso) |
| Adiantamento chamado de "vale" e sem saída do caixa | `frontend/src/features/funcionarios/FuncionariosPage.tsx:13`; `frontend/src/services/mock/funcionarios.ts` | FIN-011, glossário |
| "Encomenda de 40 pizzas" em contas a receber | `frontend/src/mocks/financeiro.ts:26` | C-Q16.2 |
| Contagem de estoque ajusta o saldo direto | `frontend/src/services/mock/estoque.ts:11-19` | FIN-021 |
| Contas das parcelas pelo valor integral, sem entrada no estoque; parcelas com data e centavos errados | `frontend/src/services/mock/compras.ts`; `frontend/src/services/mock/financeiro.ts:31-41` | FIN-018, C-Q05, C-Q08 |

### 9.2 Testes que fixam regra superada

Devem ser atualizados junto com o código correspondente, nunca antes.

| Teste | Regra antiga | Regra vigente |
|-------|--------------|---------------|
| `frontend/src/domain/painel.test.ts:43` | Total sem vencidas | FIN-017 |
| `frontend/src/domain/entregas.test.ts:12,15` | Entregas × R$ 8; acerto bloqueado | FIN-044, FIN-047, C-Q04 |
| `frontend/src/domain/caixa.test.ts:6` | ~~Esperado que depende do fundo de R$ 200 do mock~~ (atualizado em 02/12/2026) | FIN-009 |
| `frontend/e2e/entregas.spec.ts:7` | "Enviar com Diego" | C-07 |
| `frontend/e2e/pedidos.spec.ts:26` | Taxa de R$ 8,00 | EST-02 |
| `frontend/e2e/compras-financeiro.spec.ts:4-14` | Parcelas viram contas pelo valor integral, sem estoque | FIN-018, C-Q05 |
| `frontend/e2e/compras-financeiro.spec.ts:21` | Compra paga em dinheiro só sai do caixa | FIN-010 |

### 9.3 O que já está compatível e testado

Divisão em partes iguais, validação de pagamento misto e parcial e cálculo de troco (`frontend/src/domain/pagamento.ts`, testados em `frontend/src/domain/pedidos.test.ts:23-35`), compatíveis com parte da FIN-002 e da FIN-062. A conferência de diferença do caixa (`frontend/src/domain/caixa.ts:31-45`) é compatível com a FIN-007 e pode servir de modelo para a FIN-056. Tudo o mais está ausente ou superado.

---

## 10. Critérios de aceite

Cada critério se verifica por teste automatizado no backend. Os critérios 1 a 13 vêm da auditoria de rastreabilidade (`docs/AUDITORIA_RASTREABILIDADE.md`, D.5); os 14 a 30 cobrem as decisões das versões 1.0 e 1.1.

1. **Idempotência:** reenviar o mesmo pagamento (mesma chave) não cria um segundo registro; dois pagamentos legítimos iguais exigem confirmação explícita e ficam com IDs distintos (FIN-051).
2. **Pix no entregador:** a confirmação quita a parcela do pedido, cria uma pendência do entregador e **não** altera caixa nem conta; o repasse pela maquininha reduz a pendência e **não** cria venda, receita nem pagamento do pedido (FIN-053).
3. **Repasse parcial do entregador:** de R$ 50 de pendência, um repasse de R$ 30 deixa R$ 20 pendentes, ligados ao pedido e ao entregador (FIN-054).
4. **Remuneração:** nenhum cálculo desconta a remuneração do dinheiro devolvido sem uma operação explícita de compensação (FIN-043, FIN-048).
5. **Cartão:** a venda credita a conta interna uma vez; a conciliação do repasse muda o estado para "conciliado" sem novo crédito (FIN-015).
6. **Reversão:** corrigir um pagamento gera uma reversão e um novo lançamento; o saldo final é igual ao de um lançamento correto feito desde o início; nada é apagado (FIN-050).
7. **Estorno:** a devolução fica pendente até a confirmação da saída real; uma segunda devolução do mesmo valor é recusada (FIN-016).
8. **Caixa:** fechar com diferença sem justificativa é recusado; com "causa desconhecida", é aceito; o próximo turno abre normalmente (FIN-007, FIN-009).
9. **Fiado:** converter em recebível encerra a comanda sem criar pagamento; o recebível não aparece em "recebido" (FIN-005, invariante 5).
10. **Compra:** registrar a compra não muda o estoque; só o recebimento conferido muda, pela quantidade recebida (FIN-018, invariante 8).
11. **Movimentos internos:** sangria, suprimento, fundo do entregador e transferência não aparecem em receita nem em despesa (FIN-008, FIN-013, FIN-049).
12. **Autorização:** para cada operação sensível, uma chamada de API com usuário sem permissão é recusada e não grava nada (D-06, invariante 10).
13. **Conta a pagar parcial:** pagar R$ 100 de uma conta de R$ 300 deixa R$ 200 em aberto, e a conta continua entre as pendentes (FIN-017).
14. **Alocação proporcional:** com saldo de R$ 100,00 em produtos e R$ 10,00 em serviço, um pagamento de R$ 50,00 sem edição é atribuído como R$ 45,45 e R$ 4,55; a soma das atribuições é sempre igual ao valor pago; uma edição que exceda o saldo de um componente é recusada (FIN-061, FIN-064).
15. **Disponibilidade de repasse:** com R$ 4,55 de serviço recebidos no caixa e nada repassado, um repasse de R$ 4,56 é recusado e um de R$ 4,55 é aceito; duas requisições simultâneas de R$ 4,55 resultam em um único repasse (FIN-060).
16. **Custódia:** serviço atribuído a um Pix na conta pessoal do entregador não fica disponível para repasse até o repasse do entregador ser confirmado (FIN-060, FIN-053).
17. **Remoção da taxa depois do repasse:** remover a taxa de serviço de uma conta cuja taxa já foi repassada deixa o saldo da categoria negativo, visível aos proprietários; o repasse anterior continua no histórico; um novo repasse da categoria é recusado (FIN-063, FIN-060).
18. **Remoção da taxa com pago acima do novo total:** o excedente aparece como valor a devolver, sem reembolso registrado até a confirmação da devolução real (FIN-063, FIN-016).
19. **Remuneração com desconto:** numa entrega com taxa calculada de R$ X e frete grátis, a taxa cobrada é zero, a remuneração é R$ X e o desconto fica registrado com o autorizador (C-Q04).
20. **Gorjeta ao entregador:** num pedido de R$ 47 pago com R$ 50 em dinheiro, em que o entregador ficou com o troco, o acerto espera R$ 47; a entrega de R$ 47 fecha sem diferença; a entrega de R$ 45 gera pendência de R$ 2 (FIN-065, FIN-056).
21. **Taxa da operadora:** com taxa em branco, uma venda de R$ 100 em vale cria recebível de R$ 100; um repasse de R$ 94 conciliado registra R$ 6 de despesa de taxa da operadora, quita o recebível e não altera a venda nem o faturamento (FIN-066).
22. **Promoções sobrepostas:** com duas promoções automáticas válidas para o mesmo item, o preço aplicado é o menor, e só uma promoção fica registrada no item (PRC-002).
23. **Ordem promoção e desconto:** preço R$ 60, promoção R$ 50 e desconto manual de 10% resultam em R$ 45; um desconto que levaria o total abaixo de zero é recusado (PRC-001).
24. **Novo período do entregador com pendências:** iniciar o período sem a ciência registrada de um autorizado é recusado; com ciência, o período inicia e as pendências antigas continuam ligadas aos períodos de origem (FIN-057).
25. **Número do pedido:** um envio do cardápio recusado pela validação não consome número; um pedido criado e depois recusado pela equipe mantém o número, e a sequência não tem buracos causados por validação (C-Q10, D-12).
26. **Parcelas:** R$ 100,00 em 3 parcelas a partir de 31/01 gera R$ 33,33, R$ 33,33 e R$ 33,34, com vencimentos em 31/01, 28/02 (ou 29/02) e 31/03 (C-Q08).
27. **Falta no recebimento:** nota de 10 unidades com 8 recebidas gera conta a pagar pelo valor da nota, entrada de 8 no estoque e uma pendência com o fornecedor pelo valor de 2 (C-Q05).
28. **Lançamento posterior:** com o turno aberto desde 18h, um pagamento lançado às 20h45 com horário real 20h10 fica com 20h10, marcado "lançado depois" e com a auditoria do lançamento; um horário anterior a 18h ou futuro é recusado (FIN-067).
29. **Taxa de serviço por canal:** com só o salão ligado, um pedido de delivery não recebe taxa de serviço e uma mesa recebe (FIN-068).
30. **Última conta com acesso total:** remover ou rebaixar a última pessoa com acesso total é recusado (EST-06).

---

## 11. Matriz de origem

De onde vem cada ID desta versão. A matriz de rastreabilidade com o código continua em `docs/AUDITORIA_RASTREABILIDADE.md` (seção B), que deve ser atualizada a cada versão deste documento.

| Fonte | IDs |
|-------|-----|
| Base (`docs/BASE_DOCUMENTO_MESTRE.md`, commit `03fe273`) | DEC-1 a DEC-16, D-01 a D-15, C-01 a C-12 (achados) |
| Pacote de transferência (01/12/2026) | EST-01 a EST-03, C-03, C-05, C-06, C-07, C-09 a C-12, D-02 a D-06, D-08, D-10 a D-13, FIN-001 a FIN-056, invariantes 1 a 12 |
| Pacote de decisões aprovadas (01/12/2026) | C-Q01, C-Q03, C-Q04, C-Q06, C-Q07, C-Q09 a C-Q13, C-Q15, C-Q16.1 a C-Q16.5, FIN-057, PRC-001 (REG-DESC-01), FIN-058 a FIN-063 (REG-FIN-058 a 063) |
| Reconciliação com o proprietário (01/12/2026) | FIN-064 (P1), FIN-065 (P2), C-Q02 e FIN-066 (P3, I-1, I-8), C-Q14 (P4), PRC-002 (P5), C-Q05 (I-3), C-Q08 (I-4); alterações e complementos em FIN-010, FIN-040 (I-2), FIN-047 (S-1), FIN-060 (I-6), FIN-063 (I-7), C-Q10 (I-5), D-05 (S-2); invariante 13 |
| Decisões de preparação (01/12/2026, v1.1) | EST-04 (A2), EST-05 (A4), FIN-067 (A4.1), EST-06 (acesso), FIN-068 (B3); confirmação da fórmula da EST-02 (B1.1); cadastros pelas telas (B7) |
| Respostas do proprietário (02/12/2026, v1.2) | DEC-13 (autorização do backend), EST-07 (backup), EST-08 (paralelo), EST-09 (impressora); escala e cupons fora da V1 |
