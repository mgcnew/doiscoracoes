# VPS de homologação e produção (EST-04)

VPS na **BorkCloud**, contratada em 08/12/2026. Ubuntu 24.04 LTS, 4 vCPU, 5,8 GB de memória, 64 GB de disco.

Este arquivo registra o que foi feito no servidor, para refazer igual se a VPS for trocada. Senhas e chaves nunca entram aqui.

## Acesso

- SSH **só com chave** (`root`, porta 22). A chave privada fica na máquina do desenvolvimento (`~/.ssh/doiscoracoes_vps`).
- Entrada por senha desligada em `/etc/ssh/sshd_config.d/00-doiscoracoes.conf`:
  ```
  PasswordAuthentication no
  KbdInteractiveAuthentication no
  PermitRootLogin prohibit-password
  ```
- A senha do `root` continua valendo no **console web do painel da BorkCloud**, o caminho de emergência se a chave se perder.
- Para cadastrar outra chave: entrar pelo console do painel e acrescentar a chave pública em `/root/.ssh/authorized_keys`.

## Preparação feita em 08/12/2026

1. **Fuso horário** `America/Sao_Paulo` (`timedatectl set-timezone`) e o sistema atualizado (`apt-get upgrade`).
2. **Atualizações de segurança automáticas** (`unattended-upgrades`):
   - `/etc/apt/apt.conf.d/20auto-upgrades`: lista e instala todo dia;
   - `/etc/apt/apt.conf.d/52doiscoracoes-unattended`: se uma atualização pedir reinício, ele é feito às **04h30**, fora do horário do restaurante.
3. **Docker** do repositório oficial (`docker-ce`, `docker-compose-plugin`, `docker-buildx-plugin`). Os logs dos containers ficam limitados a 5 arquivos de 10 MB (`/etc/docker/daemon.json`).
4. **Firewall** (`ufw`):
   - entrada negada por padrão;
   - abertas só a **22/tcp** (SSH), a **80/tcp** e a **443/tcp e udp** (site, com HTTPS).

## Cuidado com o Docker e o firewall

Porta publicada por container (`ports:` no compose) **passa por cima do ufw**. Na VPS:
- só o proxy HTTPS publica portas (80 e 443);
- o banco e a API **não** publicam porta nenhuma e ficam só na rede interna do Docker.

O `docker-compose.yml` de desenvolvimento publica a API na rede local e não deve ser usado assim na VPS.

## Sistema no ar (08/12/2026)

- Pasta na VPS: `/opt/doiscoracoes`.
- Configuração em `/opt/doiscoracoes/.env`: endereço e senha do banco. Só existe na VPS, legível apenas pelo `root`; o modelo é `.env.prod.example`.
- Serviços (`docker-compose.prod.yml`):
  - `db`, o banco, sem porta aberta;
  - `api`, sem porta aberta;
  - `web`, o Caddy, que serve as telas, repassa `/api` e cuida do HTTPS nas portas 80 e 443.
- **Endereço:** **https://restaurantepizzaria2corações.com**, na forma técnica `xn--restaurantepizzaria2coraes-fkc60b.com`, que é o que vai no `DOMINIO` do `.env`. O `www.` leva ao principal. O endereço provisório `79-182-161-40.sslip.io` foi usado só no primeiro dia.
- **DNS na Hostinger:** `@` e `www` são registros A para `79.182.161.40`, e o CDN da Hostinger está desligado. Os registros do e-mail (MX, TXT de SPF e DMARC, CNAMEs de DKIM, `autodiscover` e `autoconfig`) **não podem ser mexidos**. Atenção: religar o CDN ou mexer no site antigo na Hostinger pode recolocar registros que apontam para a hospedagem antiga.
- **Chave do Google Maps:** `infra/vps/chave-google.sh`, desta máquina. Pede a chave escondida, testa uma rota a partir da VPS e só grava se o Google aceitar; reinicia só a API.
- **Publicar uma versão nova:** `infra/vps/publicar.sh`, desta máquina. Ele envia o código por rsync, sem o `.env` e sem `node_modules`, e reconstrói na VPS. A versão publicada fica em `/opt/doiscoracoes/VERSAO`.
- **Primeiro proprietário:** criado com `docker compose -f docker-compose.prod.yml exec api node src/cli/instalar.ts --nome Valdeci --cargo Proprietário`. O código provisório é trocado no primeiro acesso.

### Trocar para o domínio definitivo

1. No painel do domínio, criar um registro **A** com o nome escolhido (ex.: `sistema`) apontando para `79.182.161.40`.
2. Esperar o apontamento valer: `dig +short sistema.seudominio` precisa responder o IP.
3. Na VPS, trocar `DOMINIO=` no `.env` e rodar `docker compose -f docker-compose.prod.yml up -d`. O certificado novo sai sozinho.
4. Imprimir de novo os QR codes das mesas e do cardápio (Configurações), porque eles levam o endereço.

## WhatsApp do restaurante (INT-002)

Decisão de 15/12/2026: o número que o restaurante já usa, ligado pelo **Evolution API** (serviço `evolution` do compose, imagem fixa `evoapicloud/evolution-api:v2.3.8`). Ele manda os avisos do pedido a quem aceitou no cardápio e responde a quem escreve com a saudação e o link (só no horário de funcionamento, uma vez a cada 12 horas por contato).

- **Sem porta aberta:** só a API fala com ele, pela rede interna do Docker. O webhook das mensagens recebidas vai para `http://api:3333/whatsapp/entrada`, com uma senha no cabeçalho que sai da `EVOLUTION_CHAVE`.
- **Preparação feita uma vez** (antes da primeira publicação com o serviço):
  1. `EVOLUTION_CHAVE=` no `.env`, gerada com `openssl rand -hex 24`;
  2. o banco dele: `docker compose -f docker-compose.prod.yml exec db createdb -U doiscoracoes evolution`.
- **Conectar o número:** em Configurações → WhatsApp, um proprietário toca em "Conectar o WhatsApp" e lê o QR Code no celular do restaurante (Aparelhos conectados). O celular pode continuar sendo usado normalmente.
- A sessão fica no banco `evolution`, que **não** entra no backup diário: se ele se perder, basta ler o QR Code de novo.
- **Vigia:** a API confere a conexão a cada minuto (e na hora, quando o Evolution avisa). Desconectado por mais de 3 minutos, os proprietários recebem notificação no celular e um alerta no painel; desconectar pela tela não avisa.
- **Parar:** quem responde PARAR (ou SAIR, STOP) deixa de receber mensagens automáticas, a qualquer hora; VOLTAR desfaz. Fica na tabela `whatsapp_bloqueio`.
- Risco conhecido: o Evolution não é a API oficial da Meta. O uso é só para quem aceitou os avisos e para responder a quem escreveu, o que mantém o risco de bloqueio baixo.

## Notificações do celular (AVI-001 g)

- Chaves VAPID geradas na VPS em 08/12/2026, guardadas no `.env` (`VAPID_PUBLICA` e `VAPID_PRIVADA`).
- **Não trocar as chaves:** com chaves novas, todos os aparelhos precisam ativar as notificações de novo.
- Inscrições na tabela `push_inscricao`, uma por aparelho. Aparelho que desinstalou o app é apagado sozinho no primeiro envio que falhar.
