# Bebidas do Dois Corações | Auditoria de 16/12/2026

Banco PostgreSQL `doiscoracoes` na VPS de produção. A categoria Bebidas passou de 14 produtos e 25 variações para 26 produtos e 45 variações. Os 12 produtos incluídos ficaram indisponíveis. O estoque e a disponibilidade dos registros anteriores foram preservados.

## Resultado por combinação comercial

| Categoria de referência | Total | Novas | Já corretas | Preço corrigido | Pendentes |
|---|---:|---:|---:|---:|---:|
| Águas | 3 | 0 | 1 | 1 | 1 |
| Cervejas | 15 | 11 | 1 | 1 | 2 |
| Outras bebidas | 5 | 0 | 0 | 0 | 5 |
| Refrigerantes | 41 | 9 | 8 | 3 | 21 |
| Sucos | 10 | 0 | 0 | 0 | 10 |
| **Total** | **74** | **20** | **10** | **5** | **39** |

| Indicador | Quantidade |
|---|---:|
| Agrupamentos com cadastro correspondente, inclusive parcial | 10 de 25 |
| Produtos principais novos | 12 |
| Produtos principais ausentes após execução | 3 |
| Variações existentes identificadas sem ambiguidade | 15 |
| Variações cadastradas | 20 |
| Sabores estruturados cadastrados | 0 |
| Categorias cadastradas | 0 |
| Tamanhos criados | 3 |
| Nomes ajustados | 8 |
| Divergências confirmadas e corrigidas | 5 |
| Duplicatas exatas encontradas ou criadas | 0 |
| Registros genéricos com risco de duplicação | 7 |
| Combinações pendentes por estrutura ou identificação | 39 |
| Erros de persistência | 0 |

Os cinco grupos comerciais foram mantidos como referência deste relatório. Todos os cadastros reutilizam Bebidas. As operações não criaram quantidades, custos, compras ou vínculos de estoque.

## Inclusões em produção

Todas as linhas abaixo começaram indisponíveis pelo controle geral do produto. O tamanho reproduz a embalagem vinculada no banco. Long Neck permanece sem volume. Sprite 350 ml usa lata conforme confirmação.

| Categoria | Produto | Sabor ou tipo | Tamanho e embalagem | Preço | UUID do produto | UUID da variação | Estado |
|---|---|---|---|---:|---|---|---|
| Cervejas | Budweiser | — | Lata 269ml | R$ 5,00 | 0227b668-f8bb-44a8-af49-34909c48e310 | 7a4f0773-fda1-4666-a597-0a202fe06b3a | Indisponível |
| Cervejas | Corona | — | Long Neck | R$ 10,00 | 44fa545a-5565-4686-bffc-574d813d2cb8 | 88c122c6-5c40-4979-a307-dc81c4bc3deb | Indisponível |
| Cervejas | Império | — | Lata 269ml | R$ 5,00 | 37aa635c-c776-429c-a45b-ce672e3f72a4 | 1c2d5acf-d461-4918-a3f4-fd394dc8a4fe | Indisponível |
| Cervejas | Império | — | Long Neck | R$ 8,00 | 37aa635c-c776-429c-a45b-ce672e3f72a4 | 7dc1d1ea-61c3-456b-85b7-bd0579f81ae7 | Indisponível |
| Cervejas | Itaipava | — | Lata 269ml | R$ 5,00 | c40a6f51-c8cc-4f3a-a777-7f93a34ed8eb | 7b09e551-28b1-438f-92e0-1faeb437aff3 | Indisponível |
| Cervejas | Itaipava | — | Garrafa 600 ml | R$ 12,00 | c40a6f51-c8cc-4f3a-a777-7f93a34ed8eb | b4192f94-54ae-46f4-9801-1cac7efa2d1a | Indisponível |
| Cervejas | Petra | — | Lata 269ml | R$ 5,00 | dcdeaed8-bb82-473a-b0f9-38ea812a6009 | 8bd4319d-5f12-4300-ab8a-6d65f1f1259d | Indisponível |
| Cervejas | Petra | — | Garrafa 600 ml | R$ 12,00 | dcdeaed8-bb82-473a-b0f9-38ea812a6009 | a9186b41-84fb-4182-aaa7-76c6e3cbc416 | Indisponível |
| Cervejas | Skol | — | Lata 269ml | R$ 5,00 | 62a30fc6-4010-4a06-8214-19001a0fb43b | 576fb895-726c-4bdb-9ac4-74bed3ea20ee | Indisponível |
| Cervejas | Skol | — | Garrafa 600 ml | R$ 12,00 | 62a30fc6-4010-4a06-8214-19001a0fb43b | f9eea61f-b7d3-4179-a260-4e084f756d1b | Indisponível |
| Cervejas | Sol | — | Long Neck | R$ 7,00 | d284e8cd-52c1-4602-ab5b-3d619903d25f | 7855d6c3-f1d7-4417-a3ec-1c56268cb1e5 | Indisponível |
| Refrigerantes | Convenção | — | 600 ml Retornável | R$ 8,00 | 11c594d6-9cfe-4957-a744-60ec07be0dea | 2c18588e-258f-4255-9472-42d0bcbc247d | Indisponível |
| Refrigerantes | Guaraná Antarctica | — | 1 L | R$ 10,00 | 63ab86e0-6f1c-45be-abd6-08cf9e650d69 | 462e2f97-ea90-4372-82a8-24dbf84e4032 | Indisponível |
| Refrigerantes | Pepsi | — | 1 L | R$ 10,00 | 82f08067-66f1-4f0a-9e09-fa86649987a1 | fe1f290e-8dd9-4368-88a6-1958c6545c26 | Indisponível |
| Refrigerantes | Sprite | — | Garrafa 200ml | R$ 3,00 | c3a34a72-d141-4337-a25d-0f9ce32376e8 | 4497f02c-6f8c-426f-a8fc-b7bb27de6f68 | Indisponível |
| Refrigerantes | Sprite | — | Lata 350 ml | R$ 6,00 | c3a34a72-d141-4337-a25d-0f9ce32376e8 | 5ceebadd-de16-4fde-878a-8eb9abd421c2 | Indisponível |
| Refrigerantes | Sprite | — | Garrafa 600 ml | R$ 8,00 | c3a34a72-d141-4337-a25d-0f9ce32376e8 | fd5d356a-0144-46f1-bf32-1dbc29ce0f13 | Indisponível |
| Refrigerantes | Sprite | — | Garrafa 2 L | R$ 17,00 | c3a34a72-d141-4337-a25d-0f9ce32376e8 | 8aac1afd-2b71-4b24-be16-3b6156d3a9fc | Indisponível |
| Refrigerantes | Tubaína | — | 600 ml Retornável | R$ 8,00 | abd4eb2e-0f29-4ad5-af95-c82a379b777e | 03600d97-7bad-4c5d-8c30-15401ebe9197 | Indisponível |
| Refrigerantes | Tubaína | — | Garrafa 2 L | R$ 12,00 | abd4eb2e-0f29-4ad5-af95-c82a379b777e | 5e57c0c2-8bab-43a4-a99c-2a2fb087a1ec | Indisponível |

## Ajustes de preço aprovados

| Produto e variação | Antes | Lista e preço atual | Diferença | Ação |
|---|---:|---:|---:|---|
| Água Mineral Sem Gás 500 ml | R$ 3,00 | R$ 3,50 | +R$ 0,50 | Aplicado e conferido |
| Original 269 ml | R$ 6,00 | R$ 5,00 | −R$ 1,00 | Aplicado e conferido |
| Dolly Guaraná 2 L | R$ 10,00 | R$ 12,00 | +R$ 2,00 | Aplicado e conferido |
| Dolly Laranja 2 L | R$ 10,00 | R$ 12,00 | +R$ 2,00 | Aplicado e conferido |
| Kuat 2 L | R$ 16,00 | R$ 17,00 | +R$ 1,00 | Aplicado e conferido |

H2OH! 500 ml está a R$ 5,00 sem identificação de sabor. A lista propõe R$ 7,00 para cada um dos três sabores. Diferença potencial de R$ 2,00 por unidade. Confirmar o conteúdo do cadastro antes de alterar.

## Padronização dos nomes

| Antes | Depois |
|---|---|
| Cerv.original 269ml | Original |
| Cerveja.heineken | Heineken |
| Coca cola | Coca-Cola |
| Dolly laranja | Dolly Laranja |
| Fanta laranja | Fanta Laranja |
| Fanta uva | Fanta Uva |
| H2O sabores | H2OH! |
| Água sem gás | Água Mineral Sem Gás |

Na base, Fanta e Dolly ainda conservam os produtos separados por sabor. O agrupamento da interface mantém os identificadores e preços de cada opção. Amstel 269 ml, Pitu 350 ml e Coca-Cola Ks 290 ml ficaram fora da relação e foram preservados.

## Pendências e decisões

- **16 combinações com dados incompletos.** Quatro volumes de Coca-Cola podem corresponder a Tradicional ou Zero. Ponchito, H2OH! e Guaraviton têm um cadastro de 500 ml por marca, sem sabor. Os sete IDs reaparecem na tabela como candidatos. Não representam combinações confirmadas. Não houve fusões. Coca-Cola continua com seleção de tamanho até a identificação dos tipos.
- **5 tamanhos faltantes.** Original e Heineken 600 ml, Fanta Laranja e Uva 200 ml e Coca-Cola Tradicional 1 L retornável. Criá-los hoje nos produtos disponíveis liberaria venda sem confirmação física. O de Coca-Cola exige ainda distinguir o tipo.
- **3 sabores faltantes.** Dolly Limão em 350 ml e 2 L e Fanta Guaraná em 2 L. Sem criar produtos separados ou combinações não fornecidas.
- **14 combinações de produtos ausentes.** Sukita, It e Del Valle dependem de cadastro estruturado de sabores. Não foram criados registros genéricos.
- **1 decisão de marca e tipo.** Água Mineral com gás Cristal 500 ml precisa manter marca e tipo distintos no agrupamento de água. Nenhuma marca foi atribuída à água sem gás.

## Conferência individual

Preço na base é o preço normal consultado após os ajustes. Nos casos incompletos, o valor e o UUID são do candidato genérico. Travessão indica ausência de correspondência. A disponibilidade física não foi inferida.

| Nº | Categoria | Produto | Sabor ou tipo | Volume ou embalagem | Lista | Base | Classificação | UUID da variação ou candidata |
|---:|---|---|---|---|---:|---:|---|---|
| 1 | Águas | Água Mineral | Com gás · Cristal | 500 ml | R$ 5,00 | — | Decisão sobre tipo e marca | — |
| 2 | Águas | Água Mineral | Sem gás | 500 ml | R$ 3,50 | R$ 3,50 | Preço corrigido | e8bf1d2f-0baf-4e2e-98c7-a5ec0e91eaf7 |
| 3 | Águas | Água Mineral | Sem gás | 1,5 L | R$ 7,00 | R$ 7,00 | Correto | aa505019-4797-4e99-b0d5-95bd43558f19 |
| 4 | Cervejas | Budweiser | — | 269 ml | R$ 5,00 | R$ 5,00 | Novo · indisponível | 7a4f0773-fda1-4666-a597-0a202fe06b3a |
| 5 | Cervejas | Corona | — | Long Neck | R$ 10,00 | R$ 10,00 | Novo · indisponível | 88c122c6-5c40-4979-a307-dc81c4bc3deb |
| 6 | Cervejas | Heineken | — | 350 ml | R$ 8,00 | R$ 8,00 | Correto | 65598cf9-d6c2-41e6-ab9f-7e5765c6b1c9 |
| 7 | Cervejas | Heineken | — | 600 ml | R$ 18,00 | — | Tamanho faltante | — |
| 8 | Cervejas | Império | — | 269 ml | R$ 5,00 | R$ 5,00 | Novo · indisponível | 1c2d5acf-d461-4918-a3f4-fd394dc8a4fe |
| 9 | Cervejas | Império | — | Long Neck | R$ 8,00 | R$ 8,00 | Novo · indisponível | 7dc1d1ea-61c3-456b-85b7-bd0579f81ae7 |
| 10 | Cervejas | Itaipava | — | 269 ml | R$ 5,00 | R$ 5,00 | Novo · indisponível | 7b09e551-28b1-438f-92e0-1faeb437aff3 |
| 11 | Cervejas | Itaipava | — | 600 ml | R$ 12,00 | R$ 12,00 | Novo · indisponível | b4192f94-54ae-46f4-9801-1cac7efa2d1a |
| 12 | Cervejas | Original | — | 269 ml | R$ 5,00 | R$ 5,00 | Preço corrigido | 59272ef0-6d53-4ac1-90cc-b03934e3d973 |
| 13 | Cervejas | Original | — | 600 ml | R$ 15,00 | — | Tamanho faltante | — |
| 14 | Cervejas | Petra | — | 269 ml | R$ 5,00 | R$ 5,00 | Novo · indisponível | 8bd4319d-5f12-4300-ab8a-6d65f1f1259d |
| 15 | Cervejas | Petra | — | 600 ml | R$ 12,00 | R$ 12,00 | Novo · indisponível | a9186b41-84fb-4182-aaa7-76c6e3cbc416 |
| 16 | Cervejas | Skol | — | 269 ml | R$ 5,00 | R$ 5,00 | Novo · indisponível | 576fb895-726c-4bdb-9ac4-74bed3ea20ee |
| 17 | Cervejas | Skol | — | 600 ml | R$ 12,00 | R$ 12,00 | Novo · indisponível | f9eea61f-b7d3-4179-a260-4e084f756d1b |
| 18 | Cervejas | Sol | — | Long Neck | R$ 7,00 | R$ 7,00 | Novo · indisponível | 7855d6c3-f1d7-4417-a3ec-1c56268cb1e5 |
| 19 | Outras bebidas | Guaraviton | Açaí | 500 ml | R$ 5,00 | R$ 5,00 | Tipo ou sabor sem confirmação | 136a712b-682f-414d-8e77-e35c1b8c8488 |
| 20 | Outras bebidas | Guaraviton | Ginseng | 500 ml | R$ 5,00 | R$ 5,00 | Tipo ou sabor sem confirmação | 136a712b-682f-414d-8e77-e35c1b8c8488 |
| 21 | Outras bebidas | H2OH! | Citrus | 500 ml | R$ 7,00 | R$ 5,00 | Tipo ou sabor sem confirmação | 3a966f59-9d5c-4f87-a9d5-d430a37a3076 |
| 22 | Outras bebidas | H2OH! | Limão | 500 ml | R$ 7,00 | R$ 5,00 | Tipo ou sabor sem confirmação | 3a966f59-9d5c-4f87-a9d5-d430a37a3076 |
| 23 | Outras bebidas | H2OH! | Limoneto | 500 ml | R$ 7,00 | R$ 5,00 | Tipo ou sabor sem confirmação | 3a966f59-9d5c-4f87-a9d5-d430a37a3076 |
| 24 | Refrigerantes | Coca-Cola | Tradicional | 200 ml | R$ 3,00 | R$ 3,00 | Tipo ou sabor sem confirmação | 2bc48449-4c8e-486d-8348-664d7ca3c071 |
| 25 | Refrigerantes | Coca-Cola | Tradicional | 350 ml | R$ 6,00 | R$ 6,00 | Tipo ou sabor sem confirmação | 8c2eb7cc-9458-4a55-90db-69d83034b3f1 |
| 26 | Refrigerantes | Coca-Cola | Tradicional | 600 ml | R$ 8,00 | R$ 8,00 | Tipo ou sabor sem confirmação | 7f653ca1-25f8-4e49-b7f9-02457d13fc81 |
| 27 | Refrigerantes | Coca-Cola | Tradicional | 2 L | R$ 17,00 | R$ 17,00 | Tipo ou sabor sem confirmação | 7457a192-7c23-49fc-96c3-e9f2e35a93aa |
| 28 | Refrigerantes | Coca-Cola | Tradicional | 1 L retornável | R$ 10,00 | — | Tamanho faltante | — |
| 29 | Refrigerantes | Coca-Cola | Zero | 200 ml | R$ 3,00 | R$ 3,00 | Tipo ou sabor sem confirmação | 2bc48449-4c8e-486d-8348-664d7ca3c071 |
| 30 | Refrigerantes | Coca-Cola | Zero | 350 ml | R$ 6,00 | R$ 6,00 | Tipo ou sabor sem confirmação | 8c2eb7cc-9458-4a55-90db-69d83034b3f1 |
| 31 | Refrigerantes | Coca-Cola | Zero | 600 ml | R$ 8,00 | R$ 8,00 | Tipo ou sabor sem confirmação | 7f653ca1-25f8-4e49-b7f9-02457d13fc81 |
| 32 | Refrigerantes | Coca-Cola | Zero | 2 L | R$ 17,00 | R$ 17,00 | Tipo ou sabor sem confirmação | 7457a192-7c23-49fc-96c3-e9f2e35a93aa |
| 33 | Refrigerantes | Convenção | — | 600 ml retornável | R$ 8,00 | R$ 8,00 | Novo · indisponível | 2c18588e-258f-4255-9472-42d0bcbc247d |
| 34 | Refrigerantes | Dolly | Guaraná | 350 ml | R$ 4,00 | R$ 4,00 | Correto | 042c70e4-9236-4efc-81d4-7ae2ae046cce |
| 35 | Refrigerantes | Dolly | Guaraná | 2 L | R$ 12,00 | R$ 12,00 | Preço corrigido | 662a1f76-a3da-4b22-b0ae-d61580518f84 |
| 36 | Refrigerantes | Dolly | Laranja | 350 ml | R$ 4,00 | R$ 4,00 | Correto | 257df891-3a5b-4b07-baab-4c9ae08e929d |
| 37 | Refrigerantes | Dolly | Laranja | 2 L | R$ 12,00 | R$ 12,00 | Preço corrigido | 7f4da390-5f95-48bf-b279-c61ce884c146 |
| 38 | Refrigerantes | Dolly | Limão | 350 ml | R$ 4,00 | — | Sabor faltante | — |
| 39 | Refrigerantes | Dolly | Limão | 2 L | R$ 12,00 | — | Sabor faltante | — |
| 40 | Refrigerantes | Fanta | Guaraná | 2 L | R$ 17,00 | — | Sabor faltante | — |
| 41 | Refrigerantes | Fanta | Laranja | 200 ml | R$ 3,00 | — | Tamanho faltante | — |
| 42 | Refrigerantes | Fanta | Laranja | 350 ml | R$ 6,00 | R$ 6,00 | Correto | ecab9dc9-b207-4cb3-8c03-f31026cc2e0d |
| 43 | Refrigerantes | Fanta | Laranja | 600 ml | R$ 8,00 | R$ 8,00 | Correto | ef60276f-ad4b-4361-858e-992ec2ea45d3 |
| 44 | Refrigerantes | Fanta | Laranja | 2 L | R$ 17,00 | R$ 17,00 | Correto | d78c6ac5-13c2-407a-9ebe-6df8f33a4ef5 |
| 45 | Refrigerantes | Fanta | Uva | 200 ml | R$ 3,00 | — | Tamanho faltante | — |
| 46 | Refrigerantes | Fanta | Uva | 350 ml | R$ 6,00 | R$ 6,00 | Correto | 2f37cfa2-16c6-48d1-b7a9-1be876d6ee44 |
| 47 | Refrigerantes | Fanta | Uva | 600 ml | R$ 8,00 | R$ 8,00 | Correto | abd89a62-5bf4-4bc3-8bdc-d7289e444199 |
| 48 | Refrigerantes | Fanta | Uva | 2 L | R$ 17,00 | R$ 17,00 | Correto | e4121a37-c47f-4ed4-b34c-fa831188ef1c |
| 49 | Refrigerantes | Guaraná Antarctica | — | 1 L | R$ 10,00 | R$ 10,00 | Novo · indisponível | 462e2f97-ea90-4372-82a8-24dbf84e4032 |
| 50 | Refrigerantes | It | Guaraná | 2 L | R$ 12,00 | — | Produto ausente | — |
| 51 | Refrigerantes | It | Laranja | 2 L | R$ 12,00 | — | Produto ausente | — |
| 52 | Refrigerantes | It | Limão | 2 L | R$ 12,00 | — | Produto ausente | — |
| 53 | Refrigerantes | Kuat | — | 2 L | R$ 17,00 | R$ 17,00 | Preço corrigido | bdc8e2fa-f2be-44db-b8b5-02583b90cb3d |
| 54 | Refrigerantes | Pepsi | — | 1 L | R$ 10,00 | R$ 10,00 | Novo · indisponível | fe1f290e-8dd9-4368-88a6-1958c6545c26 |
| 55 | Refrigerantes | Sprite | — | 200 ml | R$ 3,00 | R$ 3,00 | Novo · indisponível | 4497f02c-6f8c-426f-a8fc-b7bb27de6f68 |
| 56 | Refrigerantes | Sprite | — | 350 ml | R$ 6,00 | R$ 6,00 | Novo · indisponível | 5ceebadd-de16-4fde-878a-8eb9abd421c2 |
| 57 | Refrigerantes | Sprite | — | 600 ml | R$ 8,00 | R$ 8,00 | Novo · indisponível | fd5d356a-0144-46f1-bf32-1dbc29ce0f13 |
| 58 | Refrigerantes | Sprite | — | 2 L | R$ 17,00 | R$ 17,00 | Novo · indisponível | 8aac1afd-2b71-4b24-be16-3b6156d3a9fc |
| 59 | Refrigerantes | Sukita | Laranja | 1 L | R$ 10,00 | — | Produto ausente | — |
| 60 | Refrigerantes | Sukita | Laranja | 2 L | R$ 12,00 | — | Produto ausente | — |
| 61 | Refrigerantes | Sukita | Limão | 2 L | R$ 12,00 | — | Produto ausente | — |
| 62 | Refrigerantes | Sukita | Uva | 2 L | R$ 12,00 | — | Produto ausente | — |
| 63 | Refrigerantes | Tubaína | — | 600 ml retornável | R$ 8,00 | R$ 8,00 | Novo · indisponível | 03600d97-7bad-4c5d-8c30-15401ebe9197 |
| 64 | Refrigerantes | Tubaína | — | 2 L | R$ 12,00 | R$ 12,00 | Novo · indisponível | 5e57c0c2-8bab-43a4-a99c-2a2fb087a1ec |
| 65 | Sucos | Del Valle | Abacaxi | 1 L | R$ 15,00 | — | Produto ausente | — |
| 66 | Sucos | Del Valle | Laranja | 1 L | R$ 15,00 | — | Produto ausente | — |
| 67 | Sucos | Del Valle | Limonada | 290 ml | R$ 8,00 | — | Produto ausente | — |
| 68 | Sucos | Del Valle | Manga | 1 L | R$ 15,00 | — | Produto ausente | — |
| 69 | Sucos | Del Valle | Maracujá | 290 ml | R$ 8,00 | — | Produto ausente | — |
| 70 | Sucos | Del Valle | Pink | 290 ml | R$ 8,00 | — | Produto ausente | — |
| 71 | Sucos | Del Valle | Uva | 1 L | R$ 15,00 | — | Produto ausente | — |
| 72 | Sucos | Ponchito | Citrus | 500 ml | R$ 5,00 | R$ 5,00 | Tipo ou sabor sem confirmação | e765ac4a-0611-40b9-a108-9053edac2786 |
| 73 | Sucos | Ponchito | Laranja | 500 ml | R$ 5,00 | R$ 5,00 | Tipo ou sabor sem confirmação | e765ac4a-0611-40b9-a108-9053edac2786 |
| 74 | Sucos | Ponchito | Maracujá | 500 ml | R$ 5,00 | R$ 5,00 | Tipo ou sabor sem confirmação | e765ac4a-0611-40b9-a108-9053edac2786 |

## Diagnóstico técnico e evidências

- **Produção.** PostgreSQL com migrações até `0044_whatsapp_parar_e_resumo`. A 0045 local não foi instalada. A versão publicada vincula preço em centavos inteiros ao UUID da variação, única por produto e tamanho. As embalagens são tamanhos autorizados por categoria. A coluna ativo define o cadastro vigente. A disponibilidade manual atua no produto inteiro. Não há controle publicado independente por tamanho, sabor ou combinação.
- **Estoque.** O vínculo com item e a quantidade por venda ficam no produto. A proteção configurável por saldo aplica-se ao cardápio público. C-12 e C-Q11 permitem à equipe vender sem saldo com aviso e auditoria, respeitando o bloqueio comercial. Nenhuma das 14 bebidas anteriores tinha controle automático ligado. As novas ficaram sem vínculo e sem saldo criado. O código local de sabores também não oferece saldo por combinação.
- **Fontes.** Documento Mestre, CAT-001, EST-001, EST-002, EST-07a, C-12 e C-Q11, arquiteturas de backend e frontend, documentação da VPS, schema, migrações 0004, 0012, 0022, 0039 e 0045, rotas de catálogo, serviços de catálogo, estrutura, pedidos, estoque, cardápio, permissões, auditoria, backup e CLI do cardápio noturno. O importador noturno é específico para pizzas e bordas. Não se executaram seeds ou inicialização da API.
- **Consultas.** Transações de leitura via SSH e psql. Foram examinados categoria, tamanho, categoria_tamanho, produto, variacao, item_estoque, movimento_estoque, kysely_migration, índices e auditoria. A rotina oficial de autorização consultou pessoa e pessoa_permissao. Os registros antigos foram considerados inclusive fora do catálogo ativo.
- **Persistência.** Scripts temporários Node enviados pela entrada padrão ao contêiner da API, usando criarTamanho, definirTamanhosDaCategoria, criarProduto, definirDisponivel, alterarProduto e definirPrecos. Foi adotado o primeiro proprietário ativo conforme a CLI do projeto, com pr_preco e pr_disp. As funções compartilharam a transação externa para impedir exposição temporária à venda. Cada lote teve simulação com reversão e repetição sem mudanças. Foram conferidos 36 eventos no primeiro lote. A segunda consulta de preços confirmou somente os cinco ajustes. Não se regravaram pedidos, promoções, imagens ou permissões.
- **Preservação.** Comparação integral dos 14 produtos antigos, exceto nomes aprovados e data de atualização, e das 25 variações, exceto os cinco preços. Conferência dos vínculos e da contagem de movimentos antes e depois dos lotes. Não houve escrita de estoque. Não foi realizada contagem física nem restauração. Confirmado arquivo automático auto-2026-12-16.dcbackup na VPS e procedimento de recuperação em Configurações.
- **Interface.** Arquivos publicados sob frontend/src — domain/cardapio.ts, features/cardapio/CardapioClientePage.tsx, features/cardapio/MontarNoCardapio.tsx, features/cardapio/grupos.ts e features/mesaQr/MesaClientePage.tsx. Teste local adicional em features/cardapio/grupos.test.ts. Relatório em docs/AUDITORIA_BEBIDAS_2026-12-16.md. O agrupamento usa apenas sabores explícitos reconhecidos e mantém o ID de origem. O serviço web foi recompilado no Docker e substituído com --no-deps. API e banco mantiveram os mesmos IDs de contêiner. Imagem anterior guardada como doiscoracoes-web:antes-sabores-1612 e arquivos anteriores em /opt/dc-cardapio-20261216-v1/antes.
- **Validação.** 148 testes locais aprovados em 36 arquivos, verificação TypeScript do frontend e build de produção aprovados. Na API publicada as 20 novas variações foram lidas e bloqueadas nos quatro canais, totalizando 80 verificações de indisponibilidade. Nenhum pedido foi enviado.
- **Teste móvel em produção.** Chrome automatizado, tela de 390 × 844. As buscas por Dolly, Fanta Uva e Coca mostraram um cartão por marca. Dolly Guaraná ofereceu 350 ml e 2 L. Fanta Uva ofereceu 350 ml, 600 ml e 2 L. Coca-Cola ofereceu somente tamanhos, inclusive o Ks anterior. Teste realizado sem envio de pedido. Não houve teste presencial do QR nem operação de caixa.
