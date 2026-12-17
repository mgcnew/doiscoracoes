import type { Cupom } from '@/domain/impressao';
import type { PayMethod } from '@/domain/pagamento';
import type { OrderType } from '@/domain/pedidos';

/** Seção 5.2 do Mestre: onde o dinheiro ficou. */
export type DestinoPagamento = 'caixa' | 'conta' | 'maquininha' | 'entregador';

/** A conta é a comanda da mesa ou o pedido de balcão, retirada e delivery. */
export interface RefConta {
  tipo: 'comanda' | 'pedido';
  id: string;
}

/** Valores em centavos (invariante 13). */
export interface Componentes {
  produtos: number;
  entrega: number;
  servico: number;
  gorjeta: number;
}

export interface PagamentoConta {
  id: string;
  meio: PayMethod;
  destino: DestinoPagamento;
  valor: number;
  componentes: Componentes;
  troco: number;
  autor: string;
  hora: string;
  lancadoDepois: boolean;
  /** Já corrigido por uma reversão. */
  revertido: boolean;
  /** É a reversão de outro pagamento. */
  reversao: boolean;
  motivo: string | null;
}

export interface DevolucaoConta {
  id: string;
  valor: number;
  meio: PayMethod;
  motivo: string;
  pedidoPor: string;
  /** Pedida, mas o dinheiro ainda não saiu (FIN-016). */
  pendente: boolean;
}

export interface DescontoConta {
  tipo: 'valor' | 'percentual';
  /** Centavos, ou centésimos de ponto no percentual (1000 = 10%). */
  valor: number;
  centavos: number;
  motivo: string;
  por: string | null;
}

export interface Conta {
  ref: RefConta;
  /** "Mesa 7" ou "Pedido #1050". */
  titulo: string;
  tipo: OrderType;
  pedidos: number[];
  itens: Array<{ descricao: string; quantidade: number; total: number }>;
  entregador: string | null;
  /** Percentual da taxa de serviço (0 quando o canal não cobra); removida a pedido do cliente. */
  servico: { percentual: number; removido: { por: string | null; motivo: string } | null };
  /** PRC-005: desconto na conta toda, sobre os produtos; `centavos` é quanto vale hoje. */
  desconto: DescontoConta | null;
  /** Produtos antes do desconto da conta; `devido.produtos` já vem com ele. */
  produtosBrutos: number;
  devido: Componentes;
  /** FIN-063: serviço já pago, com a taxa depois removida, que passou a cobrir os produtos e a entrega. */
  ajusteServico: number;
  total: number;
  totalPago: number;
  falta: number;
  /** Pago a mais, ainda sem devolução pedida. */
  aDevolver: number;
  pagamentos: PagamentoConta[];
  devolucoes: DevolucaoConta[];
  fechada: boolean;
  /** PED-003: balcão ou retirada pronto, que pode sair como retirado quando quitado. */
  prontoParaRetirar?: boolean;
  retirado?: boolean;
  /** Há pedido da mesa ainda na cozinha: a conta não fecha. */
  naCozinha: boolean;
}

export interface NovoPagamento {
  vendaRapida?: boolean;
  /** FIN-051: a mesma chave num reenvio não cria outro pagamento. */
  chave: string;
  meio: PayMethod;
  destino?: DestinoPagamento;
  /** Para a conta, sem a gorjeta. */
  valor: number;
  gorjeta: number;
  /** Dinheiro: quanto o cliente entregou. */
  recebido?: number;
  /** FIN-067: horário real, quando lançado depois. */
  ocorridoEm?: string;
  /** A pessoa confirmou que é outro pagamento, igual a um recente. */
  confirmarSemelhante?: boolean;
  /** Vale: a bandeira (PAG-002), obrigatória quando há bandeiras cadastradas. */
  bandeira?: string;
}

/**
 * Receber pagamento. Cada pagamento é gravado ao registrar (FIN-061) e só sai por reversão.
 * Erros chegam como Error com a mensagem; `codigo` = 'pagamento_semelhante' pede confirmação.
 */
export interface ContasService {
  doPedido(numero: number): Promise<Conta>;
  /** INT-004: o cupom do cliente, montado pelo servidor. */
  cupom(ref: RefConta): Promise<Cupom>;
  receber(ref: RefConta, pagamento: NovoPagamento): Promise<Conta>;
  desfazer(pagamentoId: string, motivo: string): Promise<Conta>;
  removerServico(ref: RefConta, motivo: string): Promise<Conta>;
  /** PRC-005: desconto na conta toda (dar de novo troca o anterior). */
  darDesconto(ref: RefConta, d: { tipo: DescontoConta['tipo']; valor: number; motivo: string }): Promise<Conta>;
  tirarDesconto(ref: RefConta): Promise<Conta>;
  fechar(ref: RefConta): Promise<Conta>;
  pedirDevolucao(ref: RefConta, d: { valor: number; meio: PayMethod; motivo: string }): Promise<Conta>;
  confirmarDevolucao(id: string): Promise<Conta>;
  /** FIN-005: o que falta vira conta a receber do cliente, sem pagamento; a mesa fecha. Só proprietários. */
  /** FIN-004, CLI-002: só para cliente cadastrado. */
  deixarNoFiado(ref: RefConta, f: { clienteId: string; clienteNome: string; vencimento?: string; /** C-Q06, C-Q15: motivo da exceção ao limite ou à restrição. */ excecao?: string }): Promise<Conta>;
}
