/** Foto pronta para enviar: o conteúdo em base64 e a prévia (data:), que a demonstração guarda em memória. */
export interface FotoPronta {
  base64: string;
  dataUrl: string;
}

/**
 * FOT-001: pôr, trocar ou tirar (null) a foto de uma pessoa da equipe ou de um produto.
 * Devolve o endereço novo da foto, ou null sem foto.
 */
export interface FotosService {
  daPessoa(pessoaId: string, foto: FotoPronta | null): Promise<string | null>;
  doProduto(produtoId: string, foto: FotoPronta | null): Promise<string | null>;
  /** PRM-001: imagem da promoção no carrossel do cardápio. */
  daPromocao(promocaoId: string, foto: FotoPronta | null): Promise<string | null>;
  /** FOT-002: baixa a imagem de um link (pelo servidor) para enquadrar como um arquivo escolhido. */
  doLink(url: string): Promise<File>;
}
