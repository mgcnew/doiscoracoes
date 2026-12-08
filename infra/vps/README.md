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
