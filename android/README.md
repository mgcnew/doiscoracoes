# Dois Corações para Android • teste

O app carrega o domínio oficial via HTTPS e recebe cupons do quadro principal pela ponte ImpressoraDC. Em WebViews antigos usa a rota interna dc-imprimir. A versão 0.4 mantém a impressora salva e remove a barra superior. O navegador continua usando o RawBT quando configurado. O link do painel abre o APK na página inicial, sem encaminhar pedidos ou dados do navegador.

1. Abra **Este aparelho → Aplicativo → Escolher impressora**. Na Elgin, selecione a integrada. No celular, pareie a Tomate pelo Android, toque em Bluetooth e confira o endereço do aparelho.
2. Abra **Escolher impressora** novamente e use **Imprimir teste local**. Confira “DOIS CORAÇÕES” e “TESTE 58 mm”.
3. Entre no sistema e abra Configurações → Impressão. Escolha **PDV Elgin** ou **Celular Android**, ative o perfil correspondente e use **Testar comanda**. Confira as linhas e a legibilidade antes de usar pedidos reais. Para conferir o QR, imprima um cupom com link do cardápio.
4. Se o modelo mudar, ajuste também o perfil no site. O modo compatível remove acentos antes do envio. O aplicativo não consegue restaurá-los.

A Tomate precisa aceitar Bluetooth clássico SPP e ESC/POS. O teste físico está pendente. A confirmação de envio não garante papel impresso. Confira antes de repetir. Não há retransmissão automática. Nesta versão a Elgin recebe texto, tamanho, negrito, alinhamento, avanço e QR via SDK. A inversão, o corte e o espaçamento exato em pontos não são reproduzidos na integrada.

## Compilar no Windows

Use JDK 21, Gradle 8.11.1, Android SDK 35 com Build Tools 35.0.0 e Node 26. Configure JAVA_HOME, ANDROID_HOME e PATH. Na raiz do repositório execute em PowerShell

    node android/elgin.mjs
    node android/test/cupom.mjs
    gradle -p android :app:assemblePiloto

O script confere os hashes das bibliotecas do exemplo da Elgin em LOCALAPPDATA/DoisCoracoesDev. O APK de teste fica em android/app/build/outputs/apk/piloto/app-piloto.apk. O piloto usa a assinatura local de desenvolvimento e desativa a depuração. Use o mesmo certificado para atualizar as instalações de teste. Para a distribuição definitiva, configure uma chave de produção separada.
