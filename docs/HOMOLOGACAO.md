# Homologação — roteiro (etapa 13)

Sistema no ar em **https://restaurantepizzaria2corações.com** desde 08/12/2026. O que foi feito no servidor está em `infra/vps/README.md`.

Este roteiro é o que falta para a etapa 13, na ordem sugerida. A coluna "quem" diz se depende do proprietário (no restaurante ou no painel) ou do desenvolvimento.

## 1. Entrar e configurar (proprietário, de qualquer lugar)

| # | O que fazer | Onde | Pronto? |
|---|-------------|------|---------|
| 1.1 | Entrar como **Valdeci** com o código provisório e escolher o código definitivo | Tela de entrada | ⬜ |
| 1.2 | **Dados do restaurante**: nome, CNPJ, telefone e endereço que saem no cupom | Configurações → Dados do restaurante | ⬜ |
| 1.3 | **Horários** do almoço e da noite, e os dias | Configurações → Horários | ⬜ |
| 1.4 | **Número de mesas** do salão (o sistema começa com 12) | Configurações → Salão e cozinha | ⬜ |
| 1.5 | **Taxa de entrega**, **taxa de serviço** e **formas de pagamento** (contas que recebem Pix e cartão) | Configurações | ⬜ |
| 1.6 | **Produtos** (ou pedir ao desenvolvimento para trazer os que já foram cadastrados no computador de testes) e conferir o "Vai para a cozinha" das bebidas | Produtos e cardápio | ⬜ |
| 1.7 | **Equipe**: cadastrar cada pessoa, com o perfil e as permissões; anotar o código provisório de cada uma | Configurações → Usuários e permissões | ⬜ |

## 2. No restaurante (proprietário, com o desenvolvimento por perto)

| # | O que fazer | Como conferir | Pronto? |
|---|-------------|---------------|---------|
| 2.1 | **QR codes definitivos** das mesas e do cardápio, impressos **pelo domínio** | Ler o QR com um celular fora do Wi-Fi: abre a mesa certa | ⬜ |
| 2.2 | **Impressora Celark**: no computador do caixa, deixar a tela de impressão aberta e configurar o Chrome para imprimir sem perguntar (item 6 da seção 8), com papel de 80 mm e margens "Nenhuma". Na tela da impressora, **Comanda de teste** e **Cupom de teste** (INT-004): nada cortado nas beiradas, faixa preta da observação saindo preta, QR lido pelo celular | Um pedido novo sai impresso sozinho; a pré-conta da mesa também; o delivery despachado solta o cupom do cliente | ⬜ |
| 2.3 | **Acesso só pela rede do restaurante (EST-10)**: no computador do caixa, Configurações → Acesso pela rede → marcar este aparelho; conferir o Wi-Fi no salão inteiro; testar um garçom pelo Wi-Fi e pelo 4G; só então ligar a regra (item 19) | Pelo 4G, quem não tem a permissão "Entrar fora do restaurante" não entra | ⬜ |
| 2.4 | **Aparelhos**: celular de um garçom, do entregador, tablet ou computador da cozinha, computador do caixa (item 7) | Cada um entra com o seu nome e vê a sua tela inicial | ⬜ |
| 2.5 | **Um turno de teste**: abrir o caixa, mesa com pedido, pizza meio a meio, bebida (não aparece na cozinha), mesa pede a conta (pré-conta), pagamento misto, delivery por telefone com troco, entrega e acerto do entregador, fechar o caixa às cegas | Conferir os relatórios e o caixa no fim | ⬜ |

## 2a. Antes da virada: avisos (AVI-001)

| # | O que fazer | Quem | Pronto? |
|---|-------------|------|---------|
| 2a.1 | Avisos na tela e com som: pedido novo do cardápio, pedido pronto para o garçom da mesa, mesa pediu a conta para o caixa; tela sempre acesa no caixa e na cozinha | Desenvolvimento | ✅ 08/12/2026 (testar no restaurante: o som só toca depois de a pessoa mexer na tela uma vez) |
| 2a.2 | Aplicativo instalável com notificações do celular | Desenvolvimento | ✅ 08/12/2026 |
| 2a.3 | Em cada celular (garçons, caixa, proprietários): Android/Chrome, menu ⋮ → "Instalar app"; iPhone/Safari, Compartilhar → "Adicionar à Tela de Início" e abrir pelo ícone. Depois, menu da pessoa → **Ativar notificações** → **Enviar um teste** e bloquear o celular para conferir | Cada pessoa no aparelho | ⬜ |

## 3. Por último

| # | O que fazer | Quem | Pronto? |
|---|-------------|------|---------|
| 3.1 | **Backup diário no Google Drive**: autorizar a conta Google (o terminal mostra um link; leva 1 minuto). Tudo o mais já está pronto na VPS (`infra/vps/backup-drive.sh`, sai às 5h) | Proprietário + desenvolvimento | ⬜ |
| 3.2 | **Testar a restauração** de um backup do Drive antes da virada (EST-07) | Desenvolvimento | ⬜ |
| 3.3 | **Limpar os dados de teste** antes da virada: pedidos, caixas e lançamentos feitos no turno de teste (os cadastros ficam) | Desenvolvimento, com a confirmação do proprietário | ⬜ |
| 3.4 | Chaves do **Google Maps** (Routes API; gravar com `infra/vps/chave-google.sh`, e o endereço do restaurante em Configurações → Taxa de entrega) e do **WhatsApp**, quando chegarem (itens 4 e 5) | Proprietário | ⬜ |
| 3.5 | Cancelar a hospedagem antiga na Hostinger, **sem** cancelar o domínio nem o e-mail | Proprietário | ⬜ |

## Já feito em 08/12/2026

- VPS preparada: SSH só com chave, horário de São Paulo, atualizações de segurança automáticas, Docker e firewall.
- Sistema no domínio, com HTTPS automático no endereço principal e no `www`; o banco e a API ficam fechados para a internet.
- O servidor enxerga o endereço real de quem acessa (base do item 2.3).
- Primeiro proprietário (Valdeci) criado.
- Exportação diária do backup preparada; falta só a autorização do Google Drive (3.1).

## Verificação do sistema no ar (08/12/2026)

| O que | Resultado |
|-------|-----------|
| Os 297 testes do servidor **dentro da VPS** (Node, PostgreSQL e fuso de lá), num banco temporário e isolado, apagado no fim | ✅ todos passaram (170 s) |
| Páginas pelo domínio: início, entrar, cardápio, mesa pelo QR, pedidos, cozinha, impressão, rota inexistente | ✅ abrem; os arquivos das telas carregam |
| API pública: tela de entrada, cardápio do cliente, QR inválido ("Escaneie de novo o QR que está na mesa"), rota que exige login recusada, nome inexistente responde só "Código errado" | ✅ |
| Entrada, troca do código provisório, telas com login e avisos ao vivo (SSE) passando pelo HTTPS | ✅ na mesma montagem, testada no computador do desenvolvimento antes de publicar |
| Endereço real de quem acessa chega ao servidor | ✅ |
| Certificado HTTPS da Let's Encrypt | ✅ válido até 08/03/2027, renovação automática |
| Reinício da VPS: o sistema volta sozinho | ✅ voltou em 32 s (banco, API e telas) |
| Backup automático das 3h guardado na VPS | ✅ `auto-2026-12-08` |
| Folga do servidor | ✅ 8% do disco e 5 GB de memória livres |

**Não deu para verificar sem o proprietário:**
- as telas com login, feitas por uma pessoa, no domínio (o turno de teste, item 2.5);
- a impressão na Celark;
- a rede do restaurante;
- o Google Drive.
