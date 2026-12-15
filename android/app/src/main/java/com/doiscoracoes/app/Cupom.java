package com.doiscoracoes.app;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;

// Só aceita o subconjunto emitido por frontend/src/lib/rawbt.ts.
final class Cupom {
    interface Saida {
        void texto(String linha, int posicao, int estilo, int tamanho);
        void qr(String url);
        void avancar(int linhas);
    }
    interface Acao { void executar(Saida s); }
    private final ArrayList<Acao> fila = new ArrayList<>();
    private final ByteBuffer b;
    private int pos, estilo, tamanho;
    private String url;
    private static final String CP = "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´­±‗¾¶§÷¸°¨·¹³²■ ";

    private int ler() { return b.get() & 255; }
    private static void exigir(boolean ok) {
        if (!ok) throw new IllegalArgumentException("Formato de impressão inválido");
    }
    Cupom(byte[] bytes) {
        exigir(bytes.length > 0 && bytes.length <= 65536);
        b = ByteBuffer.wrap(bytes);
        while (b.hasRemaining()) {
            exigir(fila.size() < 1000);
            int c = ler();
            if (c == 27) esc();
            else if (c == 29) gs();
            else {
                StringBuilder linha = new StringBuilder();
                while (c != 10) {
                    exigir(c >= 32 && c != 127 && linha.length() < 256);
                    linha.append(c < 128 ? (char)c : CP.charAt(c-128));
                    c = ler();
                }
                int p = pos+1, e = estilo, t = tamanho;
                fila.add(s -> s.texto(linha.toString(),p,e,t));
            }
        }
        exigir(!fila.isEmpty() && url == null);
    }
    void imprimir(Saida s) { for (Acao a : fila) a.executar(s); }

    private void esc() {
        switch (ler()) {
            case 64: pos = estilo = tamanho = 0; break;
            case 116: exigir(ler()==2); break;
            case 51: exigir(ler()<=60); break;
            case 97: pos=ler(); exigir(pos<=2); break;
            case 69: int n=ler(); exigir(n<=1); estilo=n*8; break;
            case 74: exigir(ler()<=36); fila.add(s -> s.avancar(1)); break;
            case 100: exigir(ler()==4); fila.add(s -> s.avancar(4)); break;
            default: exigir(false);
        }
    }
    private void gs() {
        switch (ler()) {
            case 33: tamanho=ler(); exigir((tamanho & ~17)==0); break;
            case 66: exigir(ler()<=1); break;
            case 86: exigir(ler()==66 && ler()==0); break;
            case 40:
                exigir(ler()==107);
                int len=ler()+256*ler();
                exigir(len>=3 && len<=1024 && ler()==49);
                int tipo=ler(), valor=ler();
                if (tipo==65) exigir(len==4 && valor==50 && ler()==0);
                else if (tipo==67) exigir(len==3 && (valor==5 || valor==6));
                else if (tipo==69) exigir(len==3 && valor==49);
                else if (tipo==80) {
                    exigir(valor==48 && url==null);
                    byte[] data=new byte[len-3];
                    b.get(data);
                    for (byte v:data) exigir(v>=32 && v<127);
                    url=new String(data,StandardCharsets.US_ASCII);
                    exigir(url.startsWith("https://"));
                } else {
                    exigir(tipo==81 && len==3 && valor==48 && url!=null);
                    String link=url;
                    fila.add(s -> s.qr(link));
                    url=null;
                }
                break;
            default: exigir(false);
        }
    }
}
