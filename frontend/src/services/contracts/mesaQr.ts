import type { Acompanhamento } from '@/domain/cardapio';
import type { AvisosDasMesas, ChamadosDaMesa, CodigoDaMesa, MesaDoCliente } from '@/domain/mesaQr';

/**
 * QR Code na mesa (MES-001). As três primeiras são do celular do cliente, sem login: o código
 * secreto da mesa é a chave. O pedido espera a equipe confirmar. As outras são da equipe.
 */
export interface MesaQrService {
  abrir(codigo: string): Promise<MesaDoCliente>;
  pedir(codigo: string, pedido: { chave: string; itens: Array<{ id: string; q: number; nome: string; preco: number }>; observacao: string }): Promise<Acompanhamento>;
  chamar(codigo: string, tipo: 'garcom' | 'conta'): Promise<ChamadosDaMesa>;
  /** Etapa de um pedido que este celular mandou, pela chave dele. */
  acompanhar(chave: string): Promise<Acompanhamento>;
  avisos(): Promise<AvisosDasMesas>;
  /** "Vou lá": o primeiro assume; se outro já foi, vem o erro com o nome dele. */
  atender(chamadoId: string): Promise<void>;
  codigos(): Promise<CodigoDaMesa[]>;
  trocarCodigo(mesa: number): Promise<CodigoDaMesa>;
}
