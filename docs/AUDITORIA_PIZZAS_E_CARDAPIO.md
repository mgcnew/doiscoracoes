# Auditoria: cadastro e venda de pizzas e refeições (09/12/2026)

Pedido do proprietário: conferir como as pizzas e as refeições são cadastradas e como aparecem para o cliente; deixar o cadastro mais fácil para quem administra e o pedido do cliente completo (tamanho, meio a meio, borda, adicionais e observação), sem perder a simplicidade.

## 1. Como está hoje

### O que já existe e funciona

| Parte | Situação |
|---|---|
| Servidor: cálculo do item | Já aceita **um ou dois sabores** (meio a meio, mesmo tamanho), **uma borda**, **vários adicionais** e **observação por item**, inclusive no pedido do cardápio do cliente. Meio a meio cobra o maior preço dos dois sabores, já com promoção (C-Q13). |
| Tamanhos | Cadastrados à parte (Produtos → Categorias e tamanhos). Na produção: **Broto** e **Tradicional**. |
| Bordas e adicionais | Cadastrados à parte (Produtos → Bordas e adicionais), com preço único ou por tamanho e as categorias em que valem. Na produção: **nenhum cadastrado ainda**. |
| Novo pedido da equipe | "Montar pizza" já oferece tamanho, meio a meio, borda, adicionais, observação e quantidade. |

### Problemas encontrados

**No cadastro (quem administra)**

| # | Problema | Efeito |
|---|---|---|
| A1 | Ao **editar**, não aparece "Como é vendido" para pizza, e um item de preço único não pode virar pizza por tamanho. | A "Pizza mussarela" da produção, cadastrada como preço único na categoria Almoço, só se corrige apagando e cadastrando de novo. |
| A2 | Ao **editar**, a **categoria** não aparece e não pode ser trocada. | Produto na categoria errada não tem conserto pela tela. |
| A3 | A **foto** só pode ser posta depois de salvar o produto novo ("Depois de cadastrar, abra o produto"). | Exige dois passos e o produto entra no cardápio sem foto. |
| A4 | Na pizza, o formulário mostra um campo de preço por tamanho, mas **não diz o que o cliente vai poder escolher** (bordas e adicionais que valem para aquela categoria). | Quem cadastra não sabe se o cliente verá borda e adicionais; hoje não verá nenhum, porque não há nenhum cadastrado. |
| A5 | Tamanhos, bordas e adicionais ficam em abas separadas, sem um caminho a partir do produto. | Quem cadastra precisa saber onde procurar. |

**No cardápio do cliente**

| # | Problema | Efeito |
|---|---|---|
| B1 | "Escolher" só oferece o **tamanho e a quantidade**. Não há meio a meio, borda, adicionais nem observação, embora o servidor aceite tudo isso. | O cliente não consegue pedir como pediria por telefone; fica com dúvida ou liga. |
| B2 | O carrinho guarda só "produto + tamanho". | Duas calabresas com bordas diferentes não cabem no carrinho. |
| B3 | Refeições e bebidas não têm observação ("sem cebola", "bem passado"). | Pedido especial só por telefone. |
| B4 | O cardápio da mesa (QR) tem os mesmos limites. | A mesma dúvida no salão. |

## 2. Proposta

### 2.1 Cadastro do produto (um formulário só, igual para novo e editar)

Ordem dos campos, de cima para baixo:

1. **Foto**: pode ser posta já no cadastro novo; é enviada logo depois de salvar, sem segundo passo.
2. **Categoria**: aparece também ao editar.
3. **Como é vendido**: Preço único, Pizza por tamanho ou Por peso, também ao editar. Trocar entre eles avisa o que muda ("os preços abaixo passam a ser por tamanho"). Os pedidos antigos não mudam.
4. **Nome** e **descrição**.
5. **Preços**: na pizza, uma linha por tamanho com um interruptor "Vende neste tamanho" e o preço (mais claro que "deixe em branco").
6. **O que o cliente pode escolher** (só pizza, só leitura): "Meio a meio com outro sabor do mesmo tamanho", "Bordas: Catupiry, Cheddar" e "Adicionais: Bacon, Ovo", tirados das bordas e adicionais que valem para a categoria, com o atalho **Cadastrar bordas e adicionais**. Sem nenhum: "Nenhuma borda nem adicional para esta categoria".
7. Horário de venda, cozinha e estoque, como hoje.

### 2.2 Cardápio do cliente: painel "Montar a pizza"

Ao tocar em **Escolher** (ou no cartão), sobe um painel com tudo em uma tela, na ordem de quem pede por telefone:

1. **Foto e descrição** do sabor.
2. **Tamanho**: Broto ou Tradicional, com o preço de cada um. Obrigatório.
3. **Inteira ou meio a meio**: em meio a meio, aparece a lista dos outros sabores no mesmo tamanho, com busca, e o aviso "Cobra o preço do sabor mais caro".
4. **Borda**: "Sem borda" já marcado, ou uma borda com o preço no tamanho escolhido. Só aparece se houver borda para a categoria.
5. **Adicionais**: caixas de marcar com o preço. Só aparece se houver adicional.
6. **Observação**: campo livre ("Ex.: sem cebola, bem assada").
7. **Quantidade** e o botão fixo embaixo: **Adicionar · R$ 62,90**, com o valor somado na hora.

No carrinho, cada pizza aparece com o que foi escolhido ("Meio Calabresa e meio Portuguesa, Tradicional + Borda catupiry · sem cebola"), com **Alterar**, **−** e **+**. Duas pizzas iguais somam; diferentes ficam em linhas separadas.

**Refeições e bebidas** continuam com − quantidade + direto no cartão. Ao tocar no cartão, o painel tem foto, descrição, **observação** e quantidade.

O **cardápio da mesa (QR)** passa a usar o mesmo painel.

### 2.3 O que não muda

O preço é sempre conferido pelo servidor (C-Q13, PRC-003). A cozinha recebe a descrição completa como já recebe do Novo pedido. Promoções continuam como estão.

## 3. Decisões do proprietário (09/12/2026)

| Pergunta | Resposta |
|---|---|
| Meio a meio: quais sabores combinam? | **Qualquer sabor**, inclusive salgada com doce. |
| Broto pode ser meio a meio? | **Sim**, nos dois tamanhos. |
| Máximo de sabores por pizza | **Dois** (inteira ou meio a meio). |
| Observação do item no cardápio do cliente | **Sim, em todos os itens**, até 200 letras, vai para a cozinha. |

Consequência já prevista no servidor: no meio a meio, as bordas e os adicionais oferecidos são os da categoria do **primeiro sabor** (o que o cliente abriu), e o preço do segundo sabor é o do mesmo tamanho.

Registrado no Documento Mestre como CAR-003.

## 5. Situação

Implementado em 09/12/2026: A1 a A4 e B1 a B4 resolvidos como na proposta (seção 2). A5 ficou com o atalho "Cadastrar bordas e adicionais" dentro do produto. Falta cadastrar na produção as bordas e os adicionais (Produtos → Bordas e adicionais) e corrigir a "Pizza mussarela", que agora pode ser feito editando o produto.

