package com.doiscoracoes.app;

import android.app.*;
import android.bluetooth.*;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.util.Base64;
import android.webkit.*;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import android.widget.*;
import java.util.*;
import java.util.concurrent.*;

public final class MainActivity extends Activity {
    private static final String HOST = "xn--restaurantepizzaria2coraes-fkc60b.com";
    private static final String CONNECT = "android.permission.BLUETOOTH_CONNECT";
    private static final UUID SERIAL = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private final ExecutorService fila = Executors.newSingleThreadExecutor();
    private final Handler ui = new Handler(Looper.getMainLooper());
    private WebView site;
    private String destino;
    private static final int ARQUIVO = 42;
    private ValueCallback<Uri[]> arquivoPendente;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout tela = new LinearLayout(this);
        tela.setOrientation(LinearLayout.VERTICAL);
        tela.setFitsSystemWindows(true);
        site = new WebView(this);
        tela.addView(site,new LinearLayout.LayoutParams(-1,0,1));
        setContentView(tela);
        destino = getPreferences(0).getString("destino","");
        WebSettings config = site.getSettings();
        config.setUserAgentString(config.getUserAgentString()+" DoisCoracoesAndroid/0.5");
        config.setJavaScriptEnabled(true);
        config.setDomStorageEnabled(true);
        config.setAllowFileAccess(false);
        config.setAllowContentAccess(false);
        config.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        site.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> resposta,
                                                        FileChooserParams params) {
                if (arquivoPendente != null || view.getUrl()==null || !oficial(Uri.parse(view.getUrl()))
                        || params.getMode()!=FileChooserParams.MODE_OPEN) {
                    resposta.onReceiveValue(null);
                    return true;
                }
                arquivoPendente = resposta;
                Intent abrir = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                Set<String> tipos = new LinkedHashSet<>();
                for (String grupo : params.getAcceptTypes()) {
                    for (String tipo : grupo.split(",")) {
                        if (tipo.contains("/")) tipos.add(tipo.trim());
                    }
                }
                if (tipos.contains("image/*") && tipos.stream().allMatch(t -> t.startsWith("image/"))) {
                    abrir.setType("image/*");
                } else {
                    abrir.setType("*/*");
                    if (!tipos.isEmpty() && !tipos.contains("application/octet-stream"))
                        abrir.putExtra(Intent.EXTRA_MIME_TYPES, tipos.toArray(new String[0]));
                }
                try {
                    try { startActivityForResult(abrir, ARQUIVO); }
                    catch (ActivityNotFoundException semDocumentos) {
                        startActivityForResult(abrir.setAction(Intent.ACTION_GET_CONTENT), ARQUIVO);
                    }
                } catch (ActivityNotFoundException | SecurityException e) {
                    concluirArquivo(null);
                    aviso("Não foi possível abrir o seletor. Confira se Arquivos ou Galeria está ativo.");
                }
                return true;
            }
        });
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(site, "ImpressoraDC",
                Collections.singleton("https://"+HOST), (view,message,origin,main,reply) -> {
                    if (main && oficial(origin)) receber(message.getData());
                });
        }
        site.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest r) {
                Uri uri = r.getUrl();
                if (oficial(uri)) return false;
                if (r.isForMainFrame() && view.getUrl()!=null && oficial(Uri.parse(view.getUrl()))) {
                    if ("dc-impressora:configurar".equals(uri.toString())) escolher();
                    else if ("dc-imprimir".equals(uri.getScheme()) && uri.isOpaque())
                        receber(uri.getEncodedSchemeSpecificPart());
                }
                return true;
            }
        });
        site.loadUrl("https://"+HOST+"/");
    }

    private void concluirArquivo(Uri uri) {
        ValueCallback<Uri[]> resposta = arquivoPendente;
        arquivoPendente = null;
        if (resposta != null) resposta.onReceiveValue(uri == null ? null : new Uri[]{uri});
    }
    @Override protected void onActivityResult(int codigo, int resultado, Intent dados) {
        super.onActivityResult(codigo, resultado, dados);
        if (codigo != ARQUIVO || arquivoPendente == null) return;
        Uri uri = resultado == RESULT_OK && dados != null ? dados.getData() : null;
        if (uri != null && (!"content".equals(uri.getScheme()) || site.getUrl()==null ||
                !oficial(Uri.parse(site.getUrl())))) {
            aviso("Não foi possível ler o arquivo. Escolha outro em Arquivos.");
            uri = null;
        }
        concluirArquivo(uri);
    }

    private void receber(String dados) {
        try {
            if (dados==null || dados.isEmpty() || dados.length()>90000) throw new IllegalArgumentException();
            enviar(Base64.decode(dados,Base64.DEFAULT));
        } catch (IllegalArgumentException ex) { aviso("Cupom inválido ou muito grande"); }
    }
    private static boolean oficial(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getEncodedAuthority());
    }
    private void aviso(String msg) {
        ui.post(() -> { if (!isDestroyed()) Toast.makeText(this,msg,Toast.LENGTH_LONG).show(); });
    }
    private String nomeDestino() {
        return destino.isEmpty() ? "Nenhuma impressora selecionada" :
            destino.equals("elgin") ? "Elgin integrada" : "Bluetooth "+destino;
    }
    private void selecionar(String id) {
        destino=id;
        getPreferences(0).edit().putString("destino",id).apply();
        aviso(nomeDestino()+" selecionada. Confira o perfil de 58 mm em Impressão.");
    }
    private void escolher() {
        new AlertDialog.Builder(this).setTitle(nomeDestino())
            .setItems(new String[]{"Elgin M10 Pro integrada","Tomate • Bluetooth pareado","Imprimir teste local"},
                (dialog,i) -> {
                    if (i==0) selecionar("elgin");
                    else if (i==1) bluetooth();
                    else enviar(new byte[]{27,64,27,116,2,68,79,73,83,32,67,79,82,65,
                        (byte)128,(byte)229,69,83,10,84,69,83,84,69,32,53,56,32,109,109,10,27,100,4});
                }).show();
    }
    private BluetoothAdapter adaptador() {
        return getSystemService(BluetoothManager.class).getAdapter();
    }
    private void bluetooth() {
        if (Build.VERSION.SDK_INT >=31 && checkSelfPermission(CONNECT)!=PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{CONNECT},1);
            return;
        }
        try {
            BluetoothAdapter a = adaptador();
            if (a==null || !a.isEnabled()) { aviso("Ative o Bluetooth no Android"); return; }
            List<BluetoothDevice> lista = new ArrayList<>(a.getBondedDevices());
            if (lista.isEmpty()) { aviso("Pareie a Tomate nas configurações do Android"); return; }
            String[] nomes = new String[lista.size()];
            for (int i=0;i<nomes.length;i++) {
                BluetoothDevice d=lista.get(i);
                nomes[i]=d.getName()+" • "+d.getAddress();
            }
            new AlertDialog.Builder(this).setTitle("Selecione a impressora")
                .setItems(nomes,(dialog,i)->selecionar(lista.get(i).getAddress())).show();
        } catch (RuntimeException e) { aviso("Bluetooth indisponível"); }
    }
    @Override public void onRequestPermissionsResult(int id,String[] p,int[] resultados) {
        super.onRequestPermissionsResult(id,p,resultados);
        if (id==1 && resultados.length>0 && resultados[0]==0) bluetooth();
        else aviso("Permissão necessária para a Tomate");
    }
    private void enviar(byte[] dados) {
        String alvo=destino;
        if (alvo.isEmpty()) { aviso("Escolha a impressora e tente novamente"); escolher(); return; }
        if (alvo.equals("elgin")) {
            try { Elgin.preparar(this); }
            catch (RuntimeException | LinkageError e) { aviso("Biblioteca Elgin indisponível neste aparelho"); return; }
        }
        fila.execute(() -> {
            try {
                Cupom cupom=new Cupom(dados);
                if (alvo.equals("elgin")) Elgin.enviar(cupom);
                else enviarBluetooth(alvo,dados);
                aviso("Cupom enviado. Confira o papel.");
            } catch (Exception | LinkageError e) {
                aviso("Falha ao imprimir. Confira o papel antes de repetir. "+
                    (e instanceof IllegalStateException ? e.getMessage() : e.getClass().getSimpleName()));
            }
        });
    }
    private void enviarBluetooth(String alvo,byte[] dados) throws Exception {
        BluetoothDevice d=adaptador().getRemoteDevice(alvo);
        try (BluetoothSocket socket=d.createRfcommSocketToServiceRecord(SERIAL)) {
            Runnable cancelar=()->{ try { socket.close(); } catch (Exception ignored) {} };
            ui.postDelayed(cancelar,20000);
            try {
                socket.connect();
                socket.getOutputStream().write(dados);
                socket.getOutputStream().flush();
            } finally { ui.removeCallbacks(cancelar); }
        }
    }
    @Override public void onBackPressed() {
        if (site.canGoBack()) site.goBack(); else super.onBackPressed();
    }
    @Override protected void onDestroy() {
        concluirArquivo(null);
        fila.shutdown();
        site.destroy();
        super.onDestroy();
    }
}
