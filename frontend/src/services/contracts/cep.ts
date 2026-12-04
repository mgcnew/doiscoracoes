export interface EnderecoDoCep {
  cep: string;
  /** Vazio em cidade de CEP único: a pessoa digita a rua. */
  rua: string;
  bairro: string;
  cidade: string;
  uf: string;
  /** CLI-004: a cidade está entre as atendidas (sem cidades configuradas, sempre). */
  atendida: boolean;
}

/** CLI-004: busca do endereço pelo CEP (pelo servidor) e as cidades onde o restaurante entrega. */
export interface CepService {
  /** null quando o CEP não existe; erro com a mensagem quando a busca não respondeu. */
  buscar(cep: string): Promise<EnderecoDoCep | null>;
  cidades(): Promise<string[]>;
}
