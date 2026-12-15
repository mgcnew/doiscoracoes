package com.doiscoracoes.app;
import java.util.Base64;
public class CupomTest implements Cupom.Saida {
    StringBuilder texto = new StringBuilder();
    public void texto(String linha,int p,int e,int t) { texto.append(linha); }
    public void qr(String link) { texto.append(link); }
    public void avancar(int n) {}
    public static void main(String[] args) {
        for (int i=0;i<args.length;i++) {
            String arg=args[i];
            CupomTest teste = new CupomTest();
            new Cupom(Base64.getDecoder().decode(arg)).imprimir(teste);
            System.out.println(teste.texto);
            String esperado = (i==1 || i==2) ? "CORACOESA Moda, nao fiscal" : "CORAÇÕESÀ Moda, não fiscal";
            if (!teste.texto.toString().equals("DOIS "+esperado+"https://example.org/cardapio")) throw new AssertionError();
        }
        try {
            new Cupom(new byte[]{27,112,0,25,25});
            throw new AssertionError();
        } catch (IllegalArgumentException expected) {}
    }
}
