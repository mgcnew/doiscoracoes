import type { ComplementoCardapio, MenuProduct, PedidoCardapio } from './cardapio';

/** MES-001: o que o celular do cliente vê ao escanear o QR da mesa. Valores em reais. */
export interface MesaDoCliente {
  mesa: number;
  produtos: MenuProduct[];
  categorias: Array<{ id: string; label: string }>;
  aberto: boolean;
  ateHora: string | null;
  avisos: string[];
  telefoneRestaurante: string;
  /** Sem comanda aberta, a mesa ainda não tem conta. */
  conta: ContaDaMesa | null;
  chamados: ChamadosDaMesa;
  /** CAR-003: bordas e adicionais, como no cardápio do cliente. */
  complementos?: ComplementoCardapio[];
}

/** Itens do pedido pelo QR: os mesmos do cardápio do cliente (pizza montada e observação). */
export type ItensDoQr = PedidoCardapio['itens'];

export interface LinhaDaConta {
  descricao: string;
  quantidade: number;
  total: number;
}

export interface ContaDaMesa {
  itens: LinhaDaConta[];
  /** Pedidos do QR que a equipe ainda não confirmou: fora do total. */
  aguardando: LinhaDaConta[];
  produtos: number;
  servico: number;
  /** 10 = 10%. */
  servicoPercentual: number;
  total: number;
  pago: number;
  falta: number;
}

export interface ChamadosDaMesa {
  garcom: boolean;
  conta: boolean;
}

/** Para a equipe: chamados em aberto e pedidos do QR esperando confirmação. */
export interface AvisosDasMesas {
  chamados: Array<{ id: string; mesa: number; tipo: 'garcom' | 'conta'; criadoEm: string }>;
  pedidos: Array<{ id: string; numero: number; mesa: number; criadoEm: string; total: number; observacao: string | null; itens: Array<{ quantidade: number; descricao: string; observacao: string | null }> }>;
}

/** O QR de cada mesa, para imprimir (Configurações → Mesas). */
export interface CodigoDaMesa {
  mesa: number;
  codigo: string;
}

/** Endereço que o QR abre: a tela da mesa no próprio sistema. */
export const enderecoDoQr = (codigo: string, origem = window.location.origin) => `${origem}/mesa/${codigo}`;
