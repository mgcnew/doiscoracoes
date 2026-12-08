# Auditoria de usabilidade — Dois Corações

Data: 08/12/2026 · Base: `main`, commit `14af4c8` · Pedida pelo proprietário antes da etapa 13 (homologação).

Esta auditoria olha o sistema do jeito que a equipe vai usar: tela por tela, nos aparelhos reais, procurando o que atrapalha, o que confunde e o que poderia poupar trabalho. Ela não muda nenhuma regra. O que depende de regra nova está separado na seção 4, para o proprietário decidir antes de qualquer implementação.

A auditoria técnica de 01/12/2026 continua em `docs/AUDITORIA_FRONTEND.md`.

---

## 1. Como foi feita

- **Modo:** demonstração (`npm run dev`), com os dados de exemplo do design. O backend estava no ar, mas entrar nele exigiria o código real das pessoas cadastradas. O que só a API faz (contagem às cegas, permissões, períodos) foi conferido no código.
- **Pessoas:** Valdeci (proprietário), Rafael (operador de caixa), Paulo (garçom) e Marcos (entregador).
- **Tamanhos:**
  - notebook do caixa, 1366 × 768 (o mais comum e o mais apertado);
  - computador, 1600 e 1920;
  - tablet, 768 × 1024;
  - celular, 390 × 844.
- **Telas:** as 29 rotas do sistema, mais o cardápio do cliente e a mesa pelo QR.
- **Cada achado tem um número (UX-nn) e uma gravidade:**
  - **Alta** atrapalha o serviço ou pode causar erro de dinheiro;
  - **Média** custa tempo ou confunde;
  - **Baixa** é acabamento.
- **Sugestão** marca o que é ideia nova, não defeito.

### Leitura rápida

O sistema está maduro. As telas do dia a dia são claras:
- os cartões de pedido têm a ação com a cor da etapa;
- a cozinha tem letra grande;
- o caixa vai por passos;
- o entregador tem botões grandes, com Mapa e Ligar;
- o cardápio do cliente guarda o endereço e a taxa.

Os problemas que mais pesam são poucos e concentrados:

1. **UX-01 (Alta).** Em Entregas, no computador, o nome do cliente e o endereço das entregas na rua **somem**. Ficam com largura zero.
2. **UX-02 (Alta).** No Novo pedido, o botão **Enviar para preparo fica fora da tela** no notebook do caixa e no celular.
3. **UX-03 (Alta).** O pedido de delivery por telefone **não registra como o cliente vai pagar nem o troco**. O entregador não vê isso no celular.
4. **UX-04 (Alta).** Conta a pagar e despesa lançadas errado **não podem ser corrigidas nem canceladas**.
5. **UX-05 (Média).** Nas Configurações, sair da tela sem salvar **perde a alteração sem aviso**.

---

## 2. Achados que valem para o sistema todo

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-05 | Média | Configurações: mudar algo e trocar de tela pelo menu descarta a mudança sem perguntar (testado com Horários → Relatórios → Configurações) | Perguntar "Sair sem salvar?" ao trocar de tela com alteração pendente. Vale também para os painéis de cadastro |
| UX-06 | Média | No notebook (768 px de altura), o menu lateral do proprietário não cabe: Funcionários fica escondido abaixo de Promoções, e só um esmaecido indica que há mais | Diminuir o espaço entre os itens nessa altura ou mostrar uma seta de "mais itens" |
| UX-07 | Média | Mesas e Cozinha não estão no menu do computador de ninguém. O caixa e o proprietário só chegam ao mapa de mesas pelo endereço; à cozinha, pelo botão dentro de Pedidos | Pôr Mesas no grupo Atendimento (para quem cria pedidos) e um atalho para a Cozinha |
| UX-08 | Baixa | O título da aba do navegador é "Dois Corações — Gestão" em todas as telas, inclusive no cardápio do cliente e na mesa pelo QR (aparece no link compartilhado e nos favoritos) | Título por tela: "Pedidos · Dois Corações", "Cardápio · Dois Corações" |
| UX-09 | Baixa | Termos: "Dinheiro devolvido por **motoboy**" no caixa; no resto do sistema é "entregador" | Usar "entregador" em todas as telas |
| UX-10 | Baixa | Botões repetidos sem dizer de quem: os dez "Mais opções" do quadro de pedidos têm o mesmo nome (o leitor de tela não sabe de qual pedido) | "Mais opções do pedido #1051" |
| UX-11 | Baixa | Trocar de tela demora de 1 a 2 s no modo de desenvolvimento, porque cada tela é carregada na primeira vez | Conferir no build da homologação; se pesar, pré-carregar as telas do perfil (já existe para algumas) |
| UX-12 | Baixa | Os dados de exemplo não batem entre telas: a conta da mesa 7 aparece como R$ 146,50, R$ 153,56 e R$ 161,15; o adiantamento do Paulo como R$ 150,00 e R$ 50,00; Vanessa como "Proprietária" e "Gerente"; Juliana e Camila têm acesso, mas não estão em Funcionários | Não é defeito das telas. Conferir na homologação, com a API, que a mesma informação dá o mesmo número em todo lugar |

---

## 3. Página por página

### 3.1 Entrar (`/entrar`)

**Bom:**
- o campo do nome já vem focado e Enter continua;
- o código aceita o teclado do computador;
- "Lembrar meu nome neste aparelho" funciona.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-13 | Média | Depois do código, a tela "Bom trabalho, Valdeci" pede mais um toque em **Continuar**. Num dia com várias trocas de pessoa no caixa, é um passo a mais em toda entrada | Entrar direto na tela inicial e mostrar o "Bom trabalho" como aviso rápido. **Decisão D-08** |
| UX-14 | Baixa | No notebook, o cartão de entrada é mais alto que a tela: sobra um vazio no meio, a página rola e "Abrir o cardápio do cliente" fica fora da vista | Cartão com a altura do conteúdo |
| UX-15 | Baixa | "Olá, valdeci" mostra o nome como foi digitado (minúsculo) | Mostrar o nome do cadastro |
| UX-16 | Baixa | "Esqueceu o código? Peça para Vanessa ou Valdeci" aparece para o próprio Valdeci | Para um proprietário: "Peça para Vanessa" |

### 3.2 Início (`/inicio`)

**Bom:**
- vendas comparadas com o mesmo dia da semana passada;
- recebido por forma de pagamento;
- "Precisa de atenção" com o link certo em cada aviso;
- a projeção avisa que não é o saldo do banco.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-17 | Média | "Precisa de atenção" (conta vencida, estoque baixo, nota para conferir, caixa com diferença) só aparece depois de rolar a página inteira de vendas | Uma faixa curta de avisos logo abaixo do resumo do topo |
| UX-18 | Baixa | No notebook, a tabela "Pedidos em andamento" rola para o lado e corta a coluna Situação | Tirar a coluna Itens nessa largura ou quebrar o texto |
| UX-19 | Baixa | O ícone de copiar nas contas a pagar não tem texto. Ele copia a linha digitável, mas só o leitor de tela sabe disso | Dica ao passar o mouse e aviso "Linha digitável copiada" |
| UX-20 | Baixa | O Início mostra "Contas a pagar até quarta, 02/12: R$ 10.518,55". O Financeiro mostra "Próximos 7 dias: R$ 10.678,45". São janelas diferentes e parecem contas diferentes | Usar a mesma janela nas duas telas, ou dizer a data final nas duas |

### 3.3 Pedidos, quadro e tabela (`/pedidos`)

**Bom:**
- a ação principal de cada cartão tem a cor da etapa;
- filtros por canal com contagem;
- busca;
- Quadro ou Tabela guardado no aparelho;
- "Mais opções" com Abrir a mesa, Receber pagamento e Reimprimir.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-21 | Média | No tablet (768 px), o quadro corta as colunas Pronto e Em entrega, e os botões aparecem truncados ("Marcar como pro…", "Retirado pelo clie…") | Duas colunas por linha no tablet, ou cartões mais estreitos com o botão em duas linhas |
| UX-22 | Baixa | Ao rolar, o título, a busca e os filtros saem da tela, e o nome das colunas não fica preso no topo | Cabeçalho das colunas fixo ao rolar |
| UX-23 | Baixa | Na tabela, no notebook, a coluna Pagamento fica cortada e os itens aparecem com reticências | Mostrar os itens inteiros ao passar o mouse ou ao tocar na linha |

### 3.4 Novo pedido (`/pedidos/novo`)

**Bom:**
- busca com Enter e "3*coca";
- Ctrl+Enter;
- Montar pizza com tamanho, meio a meio, borda, adicionais e observação;
- o cliente do delivery é achado pelo telefone, com a taxa pela rota.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-02 | **Alta** | No notebook do caixa (1366 × 768), o botão **Enviar para preparo** fica em 839 px, abaixo da tela. No celular, em 1.149 px numa tela de 844, sem barra fixa. É preciso rolar a página para enviar todo pedido | Resumo da comanda com altura da tela e o total com o botão sempre visíveis embaixo. No celular, uma barra fixa "2 itens · R$ 76,90 · Enviar" |
| UX-03 | **Alta** | Delivery e retirada por telefone **não perguntam a forma de pagamento combinada nem o troco**. Só dá para registrar depois, em Alterar o pedido (PED-002 c). O cardápio digital já pergunta | No Novo pedido de delivery: Pix, Dinheiro (com "troco para") ou Cartão na entrega. É o mesmo campo que o Alterar o pedido já tem. **Decisão D-01** |
| UX-24 | Média | Todo cartão de produto tem a etiqueta "Acabou" no canto. Parece dizer que o produto acabou, mas é o botão para **marcar** que acabou | Trocar por um ícone discreto, com o texto "Marcar como acabou" ao passar o mouse, ou levar para um menu do cartão |
| UX-25 | Baixa | As categorias "Pizzas grandes" e "Pizzas médias" ficam separadas, mas o Montar pizza já escolhe o tamanho | Uma categoria "Pizzas" e o tamanho no Montar pizza |
| UX-26 | Baixa | Na faixa de mesas do topo, o azul quer dizer "ocupada", sem legenda | Legenda curta, como no mapa do garçom |

### 3.5 Histórico de pedidos (`/pedidos/historico`)

**Bom:** a linha do tempo do pedido (recebido, preparo, servido, pago) é ótima para tirar dúvida com o cliente.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-27 | Média | "8 pedidos mostrados de 97 no dia", sem botão para ver os outros | "Mostrar mais" ou páginas. Conferir com a API |
| UX-28 | Média | O detalhe só tem "Reimprimir comanda". Não dá para reimprimir o cupom do cliente nem abrir o pedido para devolver ou corrigir | Reimprimir cupom e "Abrir o pedido" |
| UX-29 | Baixa | Sem filtro por situação (recusado, cancelado) nem por forma de pagamento, e sem total dos pedidos mostrados | Filtros e uma linha de total |
| UX-30 | Baixa | "R$ 132,70" quebra em duas linhas na coluna Total | Valor sem quebra de linha |

### 3.6 Receber pagamento (`/pedidos/:id/pagamento`)

**Bom:**
- troco calculado na hora;
- dividir em partes iguais;
- pagamentos registrados com Desfazer;
- desconto e remoção do serviço com motivo;
- Ctrl+Enter.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-31 | Sugestão | Para o "Cliente entregou", o caixa digita o valor da nota | Botões R$ 50, R$ 100 e R$ 200 ao lado do campo |
| UX-32 | Baixa | "Fechar a conta da mesa" fica abaixo da tela no notebook | Junto do botão de registrar, quando não falta nada |
| UX-33 | Baixa | No celular, os botões de dividir ("2 pessoas"… "4 pessoas") ficam espremidos | Duas linhas, ou um número com + e − |

### 3.7 Mesas e mesa aberta, no celular do garçom (`/mesas`, `/mesas/:n`)

**Bom:**
- mapa claro com legenda;
- valor na mesa;
- itens com a etapa ("Na cozinha", "Servido");
- barra inferior com Mesas, Pedidos e Novo.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-34 | Média | O mapa não mostra quando a comida de uma mesa ficou pronta. O garçom precisa abrir mesa por mesa ou ir até a cozinha | Marca "Pronto para servir" na mesa do mapa e aviso no celular do garçom da mesa |
| UX-35 | Média | "Mesa pediu a conta" abre o Receber pagamento. O garçom não marca a mesa como "pediu a conta" (o amarelo da legenda, hoje só pelo QR) nem imprime a pré-conta para levar à mesa | Marcar a mesa, avisar o caixa e imprimir a pré-conta. **Decisão D-05** |
| UX-36 | Média | "Total da mesa R$ 146,50" sem os 10% de serviço. A conta de verdade é R$ 161,15, e o garçom fala o valor errado ao cliente | "R$ 146,50 + serviço = R$ 161,15". **Decisão D-06** |
| UX-37 | Baixa | A borda de catupiry aparece como item solto, sem dizer de qual pizza | Mostrar a borda embaixo da pizza, como na cozinha |
| UX-38 | Sugestão | O mapa não mostra há quanto tempo a mesa está aberta | "há 45 min" no cartão da mesa |

### 3.8 Cozinha (`/cozinha`)

**Bom:**
- letra grande;
- tempo por pedido, com o atrasado destacado;
- o mais antigo primeiro;
- "Pronto" grande, com Desfazer no aviso.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-39 | Média | Bebidas (cerveja, suco) aparecem na tela da cozinha, junto das pizzas | Bebida não ir para a cozinha, ou ir para uma fila de bar. **Decisão D-02** |
| UX-40 | Média | A cozinha não toca som quando chega pedido novo (o som só existe nos avisos do QR das mesas) | Som curto a cada pedido novo, que dá para desligar |
| UX-41 | Baixa | O aviso "Pronto" aparece em letra pequena, numa tela vista de longe | Aviso maior nessa tela |
| UX-42 | Sugestão | O Pronto vale para o pedido inteiro; não dá para marcar a pizza pronta e o prato ainda não | Pronto por item, se a cozinha pedir |

### 3.9 Caixa do turno (`/caixa`)

**Bom:**
- os passos Abrir, Movimentar, Conferir e Fechado;
- ações do dia a dia à mão (troco, sangria, despesa);
- devoluções a fazer com "Confirmar que devolveu";
- contagem por total ou por notas;
- últimos fechamentos.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-43 | Média | O operador não tem no menu um lugar para "contas para receber agora": mesas que pediram a conta, balcão pronto sem pagar, delivery que voltou com dinheiro. Ele procura no quadro de pedidos | Uma lista "Para receber" no Caixa, com atalho para o Receber pagamento |
| UX-44 | Baixa | O menu do operador no computador não tem Novo pedido (só Pedidos; há o F2) nem Mesas | Novo pedido no menu (ver UX-07) |
| UX-45 | Conferir | No modo demonstração, o operador vê o esperado na gaveta e a contagem já vem preenchida. Com a API, a CX-001 esconde os dois (o código está pronto) | Conferir na homologação, entrando como operador |

### 3.10 Entregas (`/entregas`)

**Bom:**
- resumo no topo;
- escolha do entregador com quantas entregas ele já tem na rua;
- painel do entregador com acerto, fundo de troco, ajuste e comprovantes;
- a remuneração separada do dinheiro dos clientes, bem explicada.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-01 | **Alta** | Em "Na rua agora", no computador, o nome do cliente e o endereço ficam com **largura zero** a 1366 px (8 px a 1600 e 77 px a 1920). O número do pedido fica espremido embaixo do avatar e os quatro botões tomam a linha. Causa: a linha não quebra (`lg:flex-nowrap`) e a coluna de texto aceita encolher até zero (`EntregasPage.tsx:745-767`) | Botões numa segunda linha, ou só "Entregue" na linha e o resto em "Mais opções" |
| UX-46 | Média | "Entregue", a ação mais usada, tem o mesmo peso dos outros botões e é o último deles | "Entregue" em destaque, como no quadro de pedidos |
| UX-47 | Sugestão | Não há destaque para entrega demorando | "Na rua há 50 min" em amarelo, depois de um tempo configurável |

### 3.11 Minhas entregas e Meu acerto, no celular do entregador (`/entregador`, `/entregador/acerto`)

**Bom:**
- cartões grandes;
- Mapa e Ligar;
- "Entreguei e recebi R$ 126,00";
- pergunta como o cliente pagou;
- avisa que o troco deixado pelo cliente é dele;
- remuneração separada do dinheiro dos clientes.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-03 | **Alta** | O cartão da entrega não mostra o pagamento combinado nem "levar troco para R$ 100". O entregador descobre na porta do cliente | Mostrar "Dinheiro, troco para R$ 100" (ou "Já pago no Pix") em destaque no cartão |
| UX-48 | Média | O cartão não mostra os itens (para conferir se está levando tudo) nem o complemento ou ponto de referência do endereço | Itens e complemento no cartão, recolhidos se forem muitos |
| UX-49 | Média | O entregador não consegue avisar pelo celular "cliente não atende" ou "endereço não encontrado". Só quem cria pedidos registra o "Voltou sem entregar" (ENT-003) | Botão "Tive um problema", que avisa o caixa (o caixa continua registrando a volta). **Decisão D-03** |
| UX-50 | Baixa | O Meu acerto mostra "Dinheiro dos clientes com você: R$ 0,00" com duas entregas na rua a receber R$ 214,00 | Mostrar também "A receber nas entregas na rua: R$ 214,00" |
| UX-51 | Baixa | Os acertos anteriores não abrem o comprovante (a FIN-046 diz que o entregador vê os dele) | Tocar no acerto abre o comprovante |

### 3.12 Financeiro (`/financeiro`, `/financeiro/contas`)

**Bom:**
- vencido, próximos 7 dias, pendente e pago no topo;
- filtros;
- copiar a linha digitável;
- aviso de saldo informado há muitos dias;
- maquininha com conciliação;
- serviço e gorjeta com repasses.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-04 | **Alta** | Conta a pagar e despesa lançadas errado (valor, vencimento, fornecedor, categoria) **não podem ser editadas nem canceladas**. O serviço só tem marcar e desmarcar como paga | Editar enquanto não paga, e cancelar com motivo, tudo na auditoria. **Decisão D-04** |
| UX-52 | Média | A linha da conta não abre um detalhe: quem lançou, quando, de qual compra veio, as parcelas | Painel da conta ao tocar na linha |
| UX-53 | Média | Os adiantamentos aparecem na aba "Serviço e gorjeta" (lugar inesperado) e em Funcionários | Deixar em Funcionários e, no Financeiro, só um link |
| UX-54 | Baixa | Em Contas a receber, as linhas que não são fiado (cartão, vale, "Evento da Igreja, metade paga") não têm ação nem detalhe | Detalhe e "Receber" no que for a receber de alguém |
| UX-55 | Baixa | A aba "Pagas agora" tem um nome estranho | "Pagas este mês" |

### 3.13 Compras, fornecedores e nota fiscal (`/compras`, `/compras/nota-fiscal`)

**Bom:**
- o fornecedor com comprado no mês, em aberto e última compra;
- a conferência da nota item a item, com + e −, "ficará X un", falta destacada;
- o item novo impede de continuar até ser criado.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-56 | Média | As compras da lista do fornecedor não abrem (itens, nota, contas ligadas) | Detalhe da compra ao tocar |
| UX-57 | Média | Na nota, a coluna "Un. por embalagem" mostra 1 ao lado de "8 fardos de 6" | Mostrar 6 (ou tirar a coluna, se a quantidade já vem em unidades) |
| UX-58 | Baixa | O telefone do vendedor não é clicável | Ligar e abrir o WhatsApp |
| UX-59 | Baixa | A lista de fornecedores não tem busca. Editar e inativar fornecedor continua pendente (ETAPAS, etapa 10) | Busca, quando passar de 10 fornecedores |
| UX-60 | Baixa | O dado de exemplo "CNPJ [CNPJ DO FORNECEDOR]" aparece na tela | Só no protótipo |

### 3.14 Estoque e contagem (`/estoque`, `/estoque/:id`)

**Bom:**
- abaixo do mínimo destacado;
- baixa automática ou por contagem;
- movimentações do item ao lado;
- validade de referência;
- disponível no cardápio separado da contagem.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-61 | Média | Na contagem, a quantidade já vem preenchida com o que o sistema diz (6 un) e mostra "No sistema agora: 6 un". Isso induz a confirmar sem contar | Campo vazio, e o sistema mostra a diferença depois, como no caixa às cegas. **Decisão D-07** |
| UX-62 | Média | Conta-se um item por tela: um inventário de 40 itens vira 40 telas | Contagem em lista: todos os itens de uma categoria numa tela só |
| UX-63 | Sugestão | O que está abaixo do mínimo não vira lista de compras | "Lista de compras" agrupada por fornecedor, para copiar ou mandar pelo WhatsApp |
| UX-64 | Baixa | "Registrar entrada" leva para Compras, não para a nota nem para a compra paga na hora | Perguntar "Com nota fiscal" ou "Paga na hora" e ir direto |

### 3.15 Funcionários (`/funcionarios`)

**Bom:**
- aviso de que não é folha de pagamento;
- ficha por partes;
- atalhos de adiantamento e de consumo;
- pagar o salário descontando o que o funcionário deve.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-65 | Baixa | O valor na lista (R$ 50,00, R$ 150,00) não tem rótulo. É o adiantamento em aberto, mas a tela não diz | "deve R$ 50,00" |
| UX-66 | Baixa | "Cida, Cozin…": a função fica cortada pelo selo "Sem acesso" | Selo em outra linha |
| UX-67 | Baixa | Os proprietários não aparecem na lista, sem explicação | Uma linha "Os proprietários não entram nesta lista", se for de propósito |

### 3.16 Produtos e cardápio, Promoções (`/produtos`, `/promocoes`)

**Bom:**
- preço por tamanho na linha;
- liga e desliga com Desfazer;
- "Ver como o cliente vê";
- promoções com situação clara, Duplicar, Encerrar agora e Excluir com confirmação.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-68 | Baixa | As abas (Produtos, Categorias e tamanhos, Bordas e adicionais) ficam acima do título da página | Título primeiro, abas embaixo |
| UX-69 | Sugestão | Não há reajuste de preço em lote: no fim do ano, aumentar todas as pizzas em 5% é produto por produto | "Reajustar preços" por categoria, em % ou R$, com prévia |
| UX-70 | Baixa | Não há busca de produto | Busca, como no Estoque |
| UX-71 | Sugestão | A promoção não mostra quantas vendas teve | "Vendeu 38 nesta promoção", para saber se funcionou |

### 3.17 Clientes (`/clientes`)

**Bom:**
- busca por nome ou telefone;
- ficha com endereços e taxa;
- preferências que aparecem para quem atende;
- últimos pedidos;
- "Novo pedido" direto da ficha.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-72 | Média | Clicar na linha não abre a ficha, só a setinha no fim | A linha inteira abre |
| UX-73 | Baixa | A ficha abre já rolada: o foco vai para "Bloquear cliente" e o título "Telefones e endereços" fica sob o cabeçalho | Abrir no topo, com o foco no título |
| UX-74 | Sugestão | "Repetir este pedido" nos últimos pedidos: o cliente de telefone costuma pedir sempre a mesma coisa | Botão em cada pedido da ficha |
| UX-75 | Sugestão | Não há filtros: com fiado em aberto, com restrição, sumidos há 30 dias | Filtros; "sumidos" serve para uma promoção pelo WhatsApp |

### 3.18 Relatórios (`/relatorios`)

**Bom:**
- período comparado com o anterior;
- recebido por forma;
- mais vendidos;
- abas de Caixa, Entregadores e Serviço;
- PDF e planilha.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-76 | Média | Não há relatório de controle: cancelamentos, descontos, devoluções e itens tirados, por pessoa. É o que o dono mais usa para evitar desvio | Aba "Controle". **Decisão D-09** |
| UX-77 | Baixa | Os valores de Almoço e Noite quebram em duas linhas ("R$" em cima, número embaixo) no notebook | Valor sem quebra de linha |
| UX-78 | Sugestão | Não há venda por hora e por dia da semana (para montar a escala) nem por garçom | Junto do período livre, que continua pendente (ETAPAS, etapa 12) |

### 3.19 Configurações (`/configuracoes`)

**Bom:**
- menu de seções;
- quem pode alterar cada uma;
- salvar por seção, com "Tudo salvo";
- Usuários e permissões dentro das Configurações.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-05 | Média | Sair sem salvar perde a alteração (seção 2) | Perguntar antes de sair |
| UX-79 | Baixa | Os campos são estreitos: "Dois Corações Restaurante" aparece cortado e o Endereço ocupa uma coluna estreita | Nome e endereço na largura toda |

### 3.20 Cardápio do cliente e mesa pelo QR (`/cardapio`, `/mesa/:codigo`)

**Bom:**
- promoção no topo;
- "Acabou hoje";
- carrinho fixo;
- endereços salvos com a taxa;
- troco para;
- avisos pelo WhatsApp;
- na mesa, Chamar garçom e Pedir a conta sempre à mão.

| # | Gravidade | Achado | Sugestão |
|---|-----------|--------|----------|
| UX-80 | Conferir | "Refeições do almoço" aparece à noite no modo demonstração. A HOR-001 esconde o que está fora do turno | Conferir com a API |
| UX-81 | Sugestão | Não há previsão de entrega ("chega em 40 a 50 min") | Tempo médio configurável, mostrado antes de fazer o pedido |
| UX-82 | Sugestão | Não há observação geral do pedido ("tocar o interfone 2") | Campo opcional no fim do pedido |

---

## 4. Decisões para o proprietário

Estes pontos mudam ou completam regras. Seguindo o combinado, nada aqui é implementado antes da resposta. Cada um traz a recomendação.

| # | Pergunta | Achados | Recomendação |
|---|----------|---------|--------------|
| D-01 | No delivery e na retirada por telefone, quem atende **registra a forma de pagamento combinada** (Pix, dinheiro com troco, cartão na entrega)? É obrigatória? | UX-03 | Sim, obrigatória no delivery e opcional na retirada. O entregador vê no cartão dele |
| D-02 | **Bebidas** aparecem na tela da cozinha e na comanda da cozinha? | UX-39 | Não. Bebida sai direto para o garçom ou o balcão. Fica uma opção por produto ("vai para a cozinha"), ligada por padrão nas pizzas e refeições |
| D-03 | O **entregador** pode avisar pelo celular que não conseguiu entregar? | UX-49 | Pode avisar ("cliente não atende", "endereço não encontrado"); o caixa continua registrando a volta e decidindo a viagem paga |
| D-04 | **Corrigir conta a pagar e despesa:** quem pode editar e cancelar, e até quando? | UX-04 | Quem lança pode editar enquanto não estiver paga; cancelar pede motivo; depois de paga, só desfazendo o pagamento. Tudo na auditoria |
| D-05 | Quando a mesa pede a conta ao **garçom**, o sistema marca a mesa e imprime a pré-conta, ou o garçom já recebe? | UX-35 | Marca a mesa (amarelo), avisa o caixa e imprime a pré-conta. Receber continua com quem tem a permissão |
| D-06 | O total que o **garçom** vê na mesa inclui a taxa de serviço? | UX-36 | Mostrar os dois: "R$ 146,50 + serviço = R$ 161,15" |
| D-07 | A **contagem de estoque** é às cegas, como a do caixa? | UX-61 | Sim: campo vazio; o sistema mostra a diferença depois de contar |
| D-08 | Tirar a tela **"Bom trabalho"** depois do código e entrar direto? | UX-13 | Sim, com um aviso rápido "Bom trabalho, Rafael" |
| D-09 | Entra na V1 um **relatório de controle** (cancelamentos, descontos, devoluções e itens tirados, por pessoa)? | UX-76 | Sim. Os dados já estão na auditoria; falta a tela |

---

### Respostas do proprietário (08/12/2026)

| # | Resposta | Regra no Mestre |
|---|----------|-----------------|
| D-01 | Obrigatória no delivery; opcional na retirada | PED-004 |
| D-02 | Não: opção "vai para a cozinha" por produto, desligada nas bebidas | PED-005 |
| D-03 | **Não**: o entregador avisa por telefone. A UX-49 sai do plano | ENT-004 |
| D-04 | Quem lança edita até a conta ser paga; cancelar com motivo | FNC-003 |
| D-05 | Marca a mesa, avisa o caixa e imprime a pré-conta | MES-002 (a) |
| D-06 | Mostrar os dois totais | MES-002 (b) |
| D-07 | Sim, às cegas | EST-003 |
| D-08 | Entrar direto, com aviso rápido | EST-12 |
| D-09 | Em aberto | — |

## 5. Plano sugerido

Em lotes, do mais barato e urgente ao mais trabalhoso. Os lotes 1 e 2 cabem antes da homologação.

**Lote 1: correções sem regra nova (1 a 2 dias).**
- UX-01: Entregas, nome e endereço que somem.
- UX-02: botão Enviar fixo no Novo pedido.
- UX-05: aviso ao sair sem salvar.
- UX-21: quadro no tablet.
- UX-06 e UX-07: menu no notebook, com Mesas e Cozinha.
- UX-24: etiqueta "Acabou".
- UX-46: "Entregue" em destaque.
- UX-57: unidade da nota.
- UX-72 e UX-73: linha e ficha de Clientes.
- UX-77 e UX-30: valores quebrando linha.
- Os de gravidade baixa das seções 2 e 3: títulos das abas, termos, rótulos, campos estreitos.

**Lote 2: depende das decisões D-01, D-02, D-05, D-06 e D-08 (2 a 3 dias).**
- UX-03: pagamento combinado e troco no Novo pedido e no celular do entregador.
- UX-39 e UX-40: bebidas e som na cozinha.
- UX-34, UX-35 e UX-36: o garçom vê o que ficou pronto, marca a conta e vê o total com serviço.
- UX-13: entrada sem o passo extra.

**Lote 3: funcionalidades novas, depois da homologação ou quando a equipe pedir.**
- UX-04 (D-04): editar e cancelar contas.
- UX-76 (D-09): relatório de controle.
- UX-61 e UX-62 (D-07): contagem às cegas e em lista.
- UX-63: lista de compras.
- UX-69: reajuste em lote.
- UX-74: repetir pedido.
- UX-31: cédulas no troco.
- UX-49 (D-03): problema na entrega pelo celular.
- UX-81: previsão de entrega.
- O restante das sugestões.

**Conferir na homologação, com a API:**
- UX-45: caixa às cegas;
- UX-27: histórico com todos os pedidos;
- UX-80: almoço escondido à noite;
- UX-12: os mesmos números em todas as telas.

---

## 6. Andamento

### Lote 1, entregue em 08/12/2026

**Feitos:**
- **UX-01 e UX-46, Entregas.** A informação da entrega fica numa linha só dela, e os botões vêm embaixo, com "Entregue" em destaque à direita. Nome e endereço aparecem no notebook.
- **UX-02, Novo pedido.**
  - No computador, a tela tem a altura da janela: produtos e comanda rolam por dentro, e o total com "Enviar para preparo" fica sempre à vista.
  - No celular, uma barra fixa acima do menu mostra "2 itens · ver comanda", o total e "Enviar para preparo".
- **UX-05, Configurações.** Sair para outra tela com alteração não salva pergunta "Sair sem salvar?" e diz em quais seções. Trocar de seção não pergunta, porque a alteração continua guardada. O componente serve para outras telas (`AvisoSairSemSalvar`).
- **UX-06 e UX-07, menu.**
  - Em telas de até 800 px de altura, o menu fica mais compacto e cabe inteiro a 768 px.
  - **Mesas** entra logo abaixo de Pedidos, para quem cria pedidos e não tem o mapa como tela inicial.
  - A Cozinha continua pelo botão em Pedidos.
- **UX-08.** O título da aba diz a tela ("Pedidos · Dois Corações"), inclusive no cardápio, na mesa pelo QR, na entrada e na cozinha.
- **UX-09.** "Motoboy" virou "entregador" nos movimentos do caixa.
- **UX-10.** "Mais opções do pedido #1049", para o leitor de tela.
- **UX-14, UX-15 e UX-16, Entrar.**
  - O cartão cabe na tela do notebook.
  - O nome aparece com a inicial maiúscula.
  - "Esqueceu o código? Peça a um proprietário": os nomes de Vanessa e Valdeci estavam escritos direto no código; o mesmo valia para a tela "Sem acesso".
- **UX-19.** O botão de copiar a linha digitável no Início **não funcionava**: mostrava "ainda não disponível no protótipo" mesmo com o servidor. O servidor passou a mandar a linha digitável no painel, e o botão copia e avisa, como no Financeiro.
- **UX-21.** O quadro de pedidos no tablet ficou em duas colunas, sem cortar colunas nem botões.
- **UX-24.** No Novo pedido:
  - com mouse, "Marcar acabou" só aparece ao passar por cima do produto;
  - no toque, aparece como "Acabou?".
- **UX-26.** Legenda "ocupada" ao lado das mesas no Novo pedido.
- **UX-30 e UX-77.** Valores sem quebra de linha no Histórico e nos Relatórios.
- **UX-57 e UX-60.** Dados de exemplo corrigidos: a nota de demonstração mostra "Por unidade", e o CNPJ falso saiu dos fornecedores.
- **UX-65 e UX-66, Funcionários.** O valor na lista diz "deve", e "sem acesso" vai junto da função, sem cortar o texto.
- **UX-72 e UX-73, Clientes.**
  - A linha inteira abre a ficha.
  - Os painéis laterais abrem no topo e só põem o foco num campo; sem campo, o foco fica no próprio painel, não num botão de ação.
- **UX-79.** Nome e endereço do restaurante na largura toda.

**Achado novo, corrigido junto (UX-83, Alta):** o Novo pedido, "Levar para outra mesa" e "Mudar de mesa" tinham **12 mesas fixas no código**. Com mais mesas configuradas em Configurações → Salão, não dava para lançar pedido da mesa 13 em diante. Agora os três usam as mesas configuradas.

**Ficaram para depois.** São baixos, ou pedem mais que um ajuste de tela:
- UX-18 (tabela do Início no notebook);
- UX-22 (cabeçalho fixo das colunas);
- UX-23 (itens na tabela de pedidos);
- UX-25 (uma categoria "Pizzas");
- UX-29 (filtros do Histórico);
- UX-32 e UX-33 (Receber pagamento);
- UX-37 (borda junto da pizza na mesa);
- UX-41 (aviso maior na cozinha);
- UX-50 e UX-51 (Meu acerto);
- UX-55 (nome da aba "Pagas agora": conferir antes o que a API devolve);
- UX-58 (telefone clicável, hoje texto livre);
- UX-59, UX-64 e UX-70 (buscas e atalhos);
- UX-67 (depende de confirmar se os proprietários ficam mesmo fora de Funcionários);
- UX-68 (abas acima do título em Produtos, que pede reorganizar os cabeçalhos das três abas).

### Lote 2, entregue em 08/12/2026

- **PED-004 (UX-03).**
  - O delivery lançado pela equipe só sai com a forma de pagamento combinada; a regra vale no servidor e na tela. No Novo pedido, a pergunta "Como o cliente vai pagar" tem Dinheiro, Pix, Crédito, Débito e Vale, e "Troco para", opcional, no dinheiro.
  - O troco menor que o total é recusado.
  - O pedido guarda o combinado na linha do tempo.
  - No celular do entregador, o cartão mostra o combinado ("Dinheiro na entrega, troco para 150,00") logo abaixo do valor a receber.
- **PED-005 (UX-39).**
  - Cada produto tem "Vai para a cozinha", desligado por padrão nas bebidas: os produtos de categorias com "bebida" no nome foram desligados na migração, e os novos seguem a categoria até alguém mexer no interruptor.
  - O item do pedido guarda o que valia na hora da venda.
  - A tela da cozinha e as comandas impressas (novo, acréscimo, cancelamento e observação) deixam esses itens de fora.
  - Um pedido só com eles entra pronto, sem comanda.
- **MES-002 (UX-34, UX-35 e UX-36).**
  - "Mesa pediu a conta" marca a mesa (amarela no mapa, que também acende pelo pedido de conta do QR) e manda a **pré-conta** para a fila da Celark do caixa, com itens, produtos, serviço, total e, se houver, o já pago e o que falta.
  - Um pedido novo na mesa desfaz a marca.
  - "Receber pagamento" aparece na mesa só para quem tem a permissão do caixa.
  - Na mesa aberta: "Total dos itens" e "Com o serviço".
  - No mapa: o total com serviço e o selo **Pronto** na mesa com pedido pronto esperando o garçom.
  - O mapa acompanha os pedidos ao vivo.
- **UX-40.** A cozinha toca a campainha quando entra pedido novo e tem um botão "Som ligado / Som desligado", guardado no aparelho.
- **EST-12 (UX-13).** Com o código certo, a pessoa entra direto na tela inicial, com o aviso "Bom trabalho, Rafael.".
- **Achado novo, corrigido junto (UX-84):** o botão **Mapa** do celular do entregador nunca abriu o mapa; mostrava "ainda não disponível no protótipo" mesmo com o servidor. Agora abre o endereço no Google Maps. Sem telefone do cliente, o botão "Ligar" aparece apagado, como "Sem telefone".
- **Saiu do plano:** a UX-49 (o entregador avisar um problema pelo celular), pela decisão D-03 (ENT-004).

**Para valer com o servidor:** reconstruir a API (`docker compose up -d --build api`). Ela roda as migrações 0032 (vai para a cozinha) e 0033 (mesa pediu a conta) ao subir.

### Lote 3, primeira parte, entregue em 08/12/2026

- **UX-04 (FNC-003).**
  - Cada conta a pagar ou despesa tem **Corrigir**, que abre um painel para mudar fornecedor, detalhe, valor, vencimento, categoria e linha digitável, ou **cancelar** a conta com motivo.
  - Com pagamento, o painel pede primeiro "Desfazer o pagamento", com motivo; o dinheiro volta para a conta ou para o caixa de onde saiu.
  - A conta de salário continua mudando pela ficha do funcionário.
  - O servidor confere a regra e guarda o antes e o depois na auditoria.
- **UX-61 (EST-003).**
  - A contagem começa com o campo vazio, sem "No sistema agora".
  - Depois de salvar, a tela mostra "Você contou", "O sistema tinha" e o ajuste registrado.
- **UX-43.** O Caixa tem **Para receber agora**: as mesas que pediram a conta (com o total com serviço) e o balcão pronto com valor em aberto, cada um com "Receber".
- **UX-17.** No Início, os avisos (conta vencida, estoque baixo, nota para conferir, caixa com diferença) aparecem logo abaixo da situação, antes das vendas, no computador e no celular.
- **UX-28.** No Histórico, "Ver a conta e imprimir o cupom" abre a conta do pedido, onde estão o cupom do cliente e as devoluções.
- **Achado novo, corrigido junto (UX-85):** o "Reimprimir comanda" do Histórico nunca funcionou; mostrava "ainda não disponível no protótipo" mesmo com o servidor. Ele foi trocado pelo atalho para a conta.
- **Achado novo, ainda aberto (UX-86, Baixa):** no Histórico, "escolher outra data" também mostra "ainda não disponível". O histórico só mostra o dia de hoje.

**Para valer com o servidor:** reconstruir a API, que tem a rota nova de corrigir conta. Não há migração.
