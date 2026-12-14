# Impressoras do Dois Corações

## Celular Android e PDV

1. Faça o pareamento da Tomate no Bluetooth do Android e configure a impressora ativa no RawBT. Para o Elgin, mantenha a conexão da impressora integrada. A escolha de modelo no site só muda a formatação. Ela não troca o dispositivo dentro do RawBT.
2. No menu do usuário abra **Este aparelho → RawBT**. Também é possível abrir **Configurações → Impressão → Android**. Selecione Tomate MTI-773 ou Elgin POSGo M10 Pro. Cada modelo inicia com 58 mm, uma via e corte desligado. As preferências são locais ao navegador e valem para os usuários desse perfil.
3. Teste uma via e confira os acentos, a observação e as quebras de linha. Compare CP850 com texto simples se surgirem símbolos. Texto simples não manda comandos de estilo ou corte e escreve o link no lugar do QR. Guarde uma foto de cada teste para diagnóstico.
4. Em Mesas, com um perfil RawBT configurado, escolha a impressora do aparelho ou a fila do caixa para a pré-conta. A segunda opção depende da tela de impressão do caixa estar ativa. A entrega ao RawBT não confirma impressão física.
5. Antes de passar a única Tomate para outro celular ou ao caixa, encerre a conexão anterior. Teste na posição definitiva, com as paredes e portas do restaurante. O alcance e o uso simultâneo dependem do equipamento.

## Windows

O site inclui `frontend/public/DoisCoracoes-Impressao.exe`. Para gerar o instalador a partir de Agente.cs no Windows com .NET Framework 4.8, rode `infra/impressao/compilar.ps1` na raiz. O executável não é assinado. Em cada nova versão altere o nome versionado em Agente.cs.

1. Instale a fila ESC/POS no Windows e confira a página de teste. A versão 2 reconhece USB, DOT4, BTH, portas COM identificadas como Bluetooth pelo Windows e filas TCP/IP padrão configuradas em RAW na porta 9100. A impressora precisa suportar a conexão escolhida. Não basta o pareamento Bluetooth sem a fila. Para a Celark, confirme a interface de rede da unidade antes da configuração.
2. Encerre o agente anterior pelo ícone junto ao relógio. No site oficial abra **Configurações → Impressão**, baixe e execute o instalador e confirme o início com o Windows. Não é necessário instalar Node ou Docker. A versão 1 continua atendendo USB.
3. Clique em **Conectar**, permita o acesso local se solicitado, selecione a fila do caixa e as filas opcionais. Cada setor tem modelo, largura, caracteres, espaçamento, tamanho, corte e vias próprios. Teste cada destino com uma via e salve. As configurações anteriores são preservadas até salvar.
4. Para impressões manuais, escolha entre perguntar, seguir o documento ou fixar um setor. Para voltar a perguntar, altere **Impressões manuais** e salve novamente. A opção de lembrar o setor não modifica a fila automática.
5. Deixe a tela Impressora do caixa aberta e a fila ativada em um só computador. O setor selecionado recebe a comanda completa. Cupons e pré-contas automáticos seguem para o caixa. Se a impressão falhar após a reserva, confira papel e fila, reimprima manualmente se necessário e reative a fila.
6. Para desativar, escolha Usar navegador e use Desativar início automático e sair no ícone. Os arquivos ficam em %LOCALAPPDATA%\DoisCoracoes.

O agente escuta em 127.0.0.1:17841 e permite a origem HTTPS oficial. Essa restrição não autentica processos locais. Não abra a porta no firewall. O parâmetro /teste usa 127.0.0.1:17842 sem instalar, retornando HTTP 409 para trabalhos válidos e bloqueando a impressão.

## Limites atuais

Os destinos são locais. Uma Tomate ligada ao caixa pode receber as comandas automáticas da loja. Os celulares não enxergam diretamente as filas locais do Windows. Para rotear itens por categoria ou permitir que vários celulares escolham uma impressora remota, será necessário adicionar destinos e reservas por setor à fila do servidor.
