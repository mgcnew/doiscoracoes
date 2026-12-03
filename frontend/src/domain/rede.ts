/** EST-10: acesso só pela rede do restaurante. */
export interface AparelhoRestaurante {
  id: string;
  nome: string;
  ipv4: string | null;
  ipv6: string | null;
  /** ISO; última vez que o aparelho chamou o servidor. */
  vistoEm: string | null;
  criadoPor: string;
}

export interface SituacaoRede {
  /** false na demonstração: a regra só existe com a API. */
  disponivel: boolean;
  exigir: boolean;
  /** Endereço com que este aparelho chega ao servidor agora. */
  esteEndereco: string;
  esteNaRede: boolean;
  /** Este aparelho é um dos aparelhos do restaurante? */
  esteMarcado: boolean;
  aparelhos: AparelhoRestaurante[];
}
