# Impressão USB no Windows

O site de produção inclui `frontend/public/DoisCoracoes-Impressao.exe`. Para gerar o executável a partir de Agente.cs no Windows com .NET Framework 4.8, rode `infra/impressao/compilar.ps1` na raiz e inclua o binário atualizado na publicação. O binário não tem assinatura digital. Em uma nova versão, altere o nome versionado do executável em Agente.cs e encerre a versão anterior pelo ícone antes de instalar a nova.

1. Instale o driver e confira a fila térmica USB no Windows. Use apenas impressoras compatíveis com ESC/POS. Filas de PDF e de rede não aparecem.
2. Em Configurações → Impressão no domínio oficial, baixe o instalador e execute-o. Confirme o início automático no login. O programa fica na área de notificação e não requer Node.js, Docker ou privilégios de administrador.
3. Clique em Conectar, permita acesso local no navegador, escolha as filas e teste cada uma. Salve para ativar. A largura, as vias e o corte são comuns às duas filas. As preferências valem para o perfil do navegador. Repita a conexão em outros perfis.
4. Para impressão automática, mantenha a tela Impressora do caixa aberta e a fila ativada em uma máquina. Se o envio falhar depois da reserva, confira o papel e a fila, reimprima manualmente se necessário e reative a fila. Não há confirmação física da impressora.
5. Para remover, escolha Usar navegador, selecione Desativar início automático e sair no ícone e remova o executável em %LOCALAPPDATA%\DoisCoracoes.

O agente escuta apenas em 127.0.0.1:17841. A origem permitida é o domínio HTTPS oficial. A política de origem restringe páginas web, mas não autentica processos locais. Não abra a porta no firewall. O parâmetro /teste inicia em primeiro plano sem instalar e bloqueia a impressão, retornando HTTP 409 para um trabalho válido.
