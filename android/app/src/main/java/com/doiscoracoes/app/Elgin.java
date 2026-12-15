package com.doiscoracoes.app;

import android.app.Activity;
import com.elgin.e1.Impressora.Termica;

final class Elgin implements Cupom.Saida {
    private static void verificar(int codigo) {
        if (codigo < 0) throw new IllegalStateException("Elgin retornou " + codigo);
    }
    static void preparar(Activity activity) { verificar(Termica.setActivity(activity)); }
    static void enviar(Cupom cupom) {
        verificar(Termica.AbreConexaoImpressora(5, "", "", 0));
        try { cupom.imprimir(new Elgin()); }
        finally { Termica.FechaConexaoImpressora(); }
    }
    public void texto(String linha, int posicao, int estilo, int tamanho) {
        verificar(Termica.ImpressaoTexto(linha+"\n", posicao, estilo, tamanho));
    }
    public void qr(String url) { verificar(Termica.ImpressaoQRCode(url,5,1)); }
    public void avancar(int linhas) { verificar(Termica.AvancaPapel(linhas)); }
}
