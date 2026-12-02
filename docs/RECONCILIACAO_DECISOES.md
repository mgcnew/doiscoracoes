# Reconciliação — Auditoria × Decisões aprovadas

Data: 01/12/2026 · Branch `contratos-servicos`, commit `22a5db9` · Base: `docs/AUDITORIA_RASTREABILIDADE.md` (questões C-Q01 a C-Q16), pacote de transferência (FIN-001 a FIN-056; FIN-057 pausada)

Diagnóstico para aprovação do proprietário. **Não altera código, contratos, testes nem o Documento Mestre, e não toma decisões de negócio.**

> **Limite principal.** As aprovações posteriores (faturamento, descontos, taxa de entrega, crédito, caixa, entregadores, taxa de serviço, gorjetas, pagamentos parciais, divisão de contas) e as regras REG-DESC-01 e REG-FIN-058 a REG-FIN-063 **não estão no repositório nem no pacote**. Não foram presumidas. As questões que dependem delas estão marcadas com 📄.

Critérios usados para manter uma pergunta ao proprietário (todos precisam valer):
1. A regra atual não determina o comportamento.
2. A resposta não pode ser derivada com segurança de uma decisão aprovada.
3. Existem alternativas reais de negócio.
4. A escolha afeta a operação, o financeiro, a segurança ou a experiência do restaurante.

---

## 1. As três camadas

| Camada | Situação real |
|---|---|
| **Aprovado no planejamento** | Estrutura, C-03 a C-12, D-02 a D-13, Entrega, Tecnologia, FIN-001 a FIN-056 (pacote, em versão resumida). FIN-057 pausada. As aprovações posteriores e as REG foram citadas, mas seus textos não foram fornecidos. |
| **Documentado no repositório** | **Nenhuma decisão aprovada está documentada como aprovada.** Não existe Documento Mestre: há só `docs/BASE_DOCUMENTO_MESTRE.md`, que declara que "não toma decisões". `docs/AUDITORIA_RASTREABILIDADE.md` reproduz os resumos do pacote, mas é um relatório e ainda não foi commitada. |
| **Implementado e testado** | Só regras do protótipo com teste unitário que também valem pelas decisões aprovadas: divisão em partes iguais e pagamentos mistos (`frontend/src/domain/pagamento.ts`), fechamento de caixa com diferença justificada (`frontend/src/domain/caixa.ts:41`), aviso de conta duplicada (`frontend/src/domain/financeiro.ts:56`), conferência de quantidade recebida (`frontend/src/domain/compras.ts:22`) e saldo único de estoque. **Nenhuma FIN tem implementação real**, porque não há backend. |

---

## 2. Reavaliação de C-Q01 a C-Q16 e da FIN-057

Legenda: ✅ resolvida · 🟡 parcial · 🔴 aberta · 📄 depende de um texto não fornecido · 🔧 tarefa técnica · ⚙️ parâmetro operacional

Em nenhuma das questões abaixo a decisão consta no Documento Mestre, porque ele não existe. Por isso essa coluna foi omitida.

| Questão | O que a auditoria apontou | Regra aprovada com evidência | Contradição? | Situação após os 4 critérios |
|---|---|---|---|---|
| **C-Q01** Faturamento e classificação das taxas | Falta definir faturamento, recebimento e resultado, e como classificar taxa de entrega, remuneração, gorjeta, taxa de serviço e vale | Parcial: FIN-003 separa a gorjeta dos produtos; FIN-012 dá categoria própria às retiradas; FIN-047 diz que a taxa vai integralmente ao entregador | Não | 📄 Há aprovações citadas sobre faturamento, gorjeta e taxa de serviço. Sem elas, continua aberta. |
| **C-Q02a** Pix pela maquininha | A FIN-053 distingue esse Pix, mas não diz como ele entra | FIN-015 (meio intermediado: crédito interno e conciliação do repasse) | Não | 🔧⚙️ Derivável por analogia com a FIN-015. Falta só informar em qual conta financeira ele cai. Pode ser vetado. |
| **C-Q02b** Vale-refeição | Existe no protótipo (`domain/pagamento.ts:3`), sem nenhuma regra | Nenhuma | Não | 🔴 O restaurante aceita vale-refeição na V1? É uma escolha real de negócio. |
| **C-Q03** Remover item de pedido confirmado | Sobreposição entre FIN-001 (motivo obrigatório) e FIN-037 (alteração livre) | As duas aprovadas | **Sim, sobreposição real** | 🔴 Aberta. Atende aos 4 critérios. |
| **C-Q04a** Valores da taxa de entrega | Faltam valor-base, valor por km, origem e área atendida | A regra de cálculo está aprovada (Entrega, FIN-039, FIN-040) | Não | ⚙️ Parâmetro, não decisão. Pode haver aprovação posterior sobre taxa de entrega. |
| **C-Q04b** Desconto na taxa e remuneração | A FIN-047 fala em taxa "cobrada", e isso fica ambíguo quando a taxa tem desconto | FIN-047 | Não | 📄 Depende das aprovações sobre descontos e entregadores. |
| **C-Q05** Falta no recebimento de compra | Contas a pagar pelo valor da nota ou abatidas? | FIN-018 (compra, recebimento e pagamento separados), FIN-028 (Contas a Pagar só muda por operação vinculada), FIN-019 (abatimento, crédito ou reembolso) | Não | 🔧 **Derivável**: a conta fica pelo valor da nota e a falta vira pendência com o fornecedor, tratada pela FIN-019. Não precisa perguntar. |
| **C-Q06** Fiado acima do limite de crédito | Bloqueia, pede autorização ou só avisa? | FIN-005/006 não dizem | Não | 📄 Há aprovações citadas sobre crédito. |
| **C-Q07** Excedente no fechamento do caixa | Retirar ou deixar na gaveta? | FIN-009 (o dinheiro fica entre turnos; quem assume conta) + FIN-008 (sangria com permissão) | Não | 🔧 **Derivável**: retirar é só uma sangria opcional, e o restante fica para quem assume. Nenhuma regra exige retirada obrigatória. Falta conferir com a aprovação posterior sobre caixa. |
| **C-Q08** Centavos e datas das parcelas | Regra de arredondamento e calendário | Nenhuma | — | 🔧 **Técnica**: qualquer convenção respeita a soma. Padrão proposto: a última parcela ajusta os centavos, mesmo dia do mês (último dia em meses curtos), datas editáveis, sem adiar para dia útil na V1; nas notas fiscais valem as datas do fornecedor. Verificar se as aprovações sobre pagamentos parciais mudam algo. |
| **C-Q09** Documento fiscal na V1 | NFC-e ou só comprovante? | Nenhuma | — | 🔴 Aberta. Envolve obrigação legal; convém ouvir o contador. |
| **C-Q10** Número do pedido do cardápio | No envio ou na confirmação? | D-12 ("criação efetiva") + C-05 | Não | 🔧 **Técnica**: o pedido existe no Quadro desde o envio e pode ser recusado com registro. O número sai no envio, e os recusados mantêm o número. A sequência continua contínua. |
| **C-Q11** Sentido de "venda interna" e indisponibilidade por canal | Termo ambíguo | C-12 + FIN-022 | Não | 🔧 **Leitura coerente**: a indisponibilidade automática vale no cardápio público, e a equipe pode vender sem saldo, com aviso. Confirmar pela redação original, quando houver. |
| **C-Q12** Base da taxa de serviço | Sobre o total com desconto? Só nas mesas? | FIN-003 não diz | Não | 📄 Há aprovações citadas sobre a taxa de serviço. |
| **C-Q13** Desconto somado a promoção | Acumulam? Como fica o meio a meio? | Nenhuma | — | 📄 Provavelmente coberta pela REG-DESC-01. |
| **C-Q14** Consumo de funcionário | É venda? A que preço? Baixa o estoque? | A FIN-011 trata só de vales | — | 🔴 Aberta: afeta receita e estoque. |
| **C-Q15** "Restrição" na FIN-006 | Campo do cliente ou inadimplência? | Ambígua | — | 📄 Depende das aprovações sobre crédito. |
| **C-Q16a** Feriados e exceções de horário | — | C-05 (fora do horário não conclui pedido) | — | 🔴 Aberta: a V1 precisa de exceções de horário, ou basta um "fechar hoje" manual? |
| **C-Q16b** Encomendas com data futura | O protótipo tem a encomenda da Igreja Matriz (`mocks/financeiro.ts:26`) | A FIN-052 cobre o sinal, não a data futura | — | 🔴 Aberta: entra na V1? |
| **C-Q16c** Escala e folga de entregadores | — | C-07 (escolha manual) | — | ✅ **Não é necessária**: com escolha manual, basta marcar o entregador como ativo no turno (🔧). A escala fica como expansão futura. |
| **C-Q16d** LGPD (retenção e exportação) | — | A FIN-032 cita a LGPD | — | 🔴 Aberta, mas pode ser decidida antes de usar dados reais, sem travar o modelo. |
| **C-Q16e** Fidelidade | — | Nenhuma | — | ✅ **Fora da V1**: sem regra aprovada, não se constrói. Não precisa perguntar. |
| **FIN-057** Pendências do entregador ao longo do tempo | Pausada | FIN-044, FIN-054 e FIN-056 já exigem pendências individualizadas, vinculadas e mantidas até a regularização | Não | 🟡 **Quase tudo já está coberto.** O acúmulo entre turnos e dias e a liquidação vinculada já decorrem dessas três. Sobra uma única pergunta: haverá alerta por valor ou antiguidade, e ele bloqueia novos despachos? |

---

## 3. Resumo por situação

- **Resolvidas ou não necessárias:** C-Q16c e C-Q16e.
- **Viram tarefa técnica, mantendo direito de veto:** C-Q02a, C-Q05, C-Q07, C-Q08, C-Q10 e C-Q11.
- **Parciais:** FIN-057 (resta só a pergunta do alerta) e C-Q01 (a gorjeta já está separada).
- **Abertas de fato (6):** C-Q02b, C-Q03, C-Q09, C-Q14, C-Q16 (a, b, d) e o resíduo da FIN-057.
- **Dependem de textos não fornecidos (7):** C-Q01, C-Q04b, C-Q06, C-Q07 (para confirmar), C-Q12, C-Q13 e C-Q15.

---

## 4. Decisões complementares, duplicações e contradições

- **Entre as aprovações disponíveis:** a única sobreposição real é FIN-001 × FIN-037 (C-Q03). As complementaridades da auditoria (seção C.5) continuam válidas.
- **FIN-057 é quase toda redundante** com FIN-044, FIN-054 e FIN-056. Recomenda-se reduzi-la à questão do alerta, em vez de aprovar uma regra nova inteira.
- **REG-DESC-01 e REG-FIN-058 a REG-FIN-063:** **não podem ser avaliadas sem o texto.** Quando chegarem, serão conferidos três pontos:
  - **Duplicação** com FIN-002 (divisão de conta), FIN-052 e FIN-055 (pagamentos parciais), C-03 (descontos) e FIN-047 (remuneração do entregador).
  - **Contradição** com as invariantes do pacote (nenhuma compensação automática, nada sobrescrito, movimento interno não é receita).
  - **Complexidade desnecessária:** regras que pedem estados ou aprovações a mais sem resolver uma das questões abertas.

---

## 5. Parâmetros operacionais ainda não definidos

São dados, não decisões. Podem ser preenchidos em Configurações depois que o sistema estiver pronto:
- **Taxa de entrega:** valor-base até 3 km, valor por km excedente, endereço de origem e raio máximo ou área atendida.
- **Taxa de serviço:** o percentual padrão.
- **Contas financeiras:** a lista (caixa, bancos, maquininha), os saldos iniciais e a conta de destino de cada meio de pagamento.
- **Funcionamento:** horários e turnos reais. Os do design (11h às 15h, 18h às 23h30, segunda à noite fechado) não foram confirmados.
- **Cadastro do restaurante:** CNPJ e endereço.
- **Categorias:** de despesa e de fornecedor.
- **Limites e alertas:**
  - limite de despesa no caixa (R$ 150 inicial, já aprovado na FIN-010);
  - antecedência do alerta de validade;
  - prazo do alerta de conta a receber em atraso;
  - estoque mínimo por produto;
  - limite de crédito por cliente;
  - fator de conversão de embalagem por produto;
  - tempo de atraso na cozinha (12 minutos no design, sem confirmação).
- **WhatsApp:** os modelos de mensagem das notificações.

---

## 6. Pendências técnicas (não exigem decisão do proprietário)

Continuam as da seção D de `docs/AUDITORIA_RASTREABILIDADE.md` (D-T01 a D-T26), entre elas o livro financeiro imutável, o pagamento com identificador único e idempotência, PIN com hash, permissões no backend por pessoa, trilha de auditoria, a separação entre comanda e pedido e o catálogo central.

Somam-se as derivações desta reconciliação: C-Q02a, C-Q05, C-Q07, C-Q08, C-Q10, C-Q11 e C-Q16c. A proposta é registrá-las no Documento Mestre como **interpretações técnicas, sujeitas ao veto do proprietário**, e não como decisões dele.

---

## 7. Próximos passos, por prioridade

1. **O proprietário envia os textos integrais** das aprovações posteriores e das REG-DESC-01 e REG-FIN-058 a 063. Para cada uma: ID, texto completo, data e situação (aprovada ou proposta). Se houver, também o texto original das FIN-001 a FIN-056, porque o pacote traz só um resumo.
2. **Confronto desses textos** com as questões acima e com as FIN, em uma rodada curta.
3. **O proprietário responde só as perguntas que sobrarem.** Hoje são 6, e talvez menos depois do passo 2. Também confirma ou veta as interpretações técnicas da seção 6.
4. **Autorização do Documento Mestre v1**, um arquivo único e versionado no repositório, que consolida o pacote, as aprovações posteriores, as interpretações e as regras do protótipo marcadas como superadas.
5. **Autorização do início do backend** (decisão 13), começando pela fundação, que não depende de nenhuma questão aberta: livro financeiro, pagamentos, autenticação, permissões e auditoria.
