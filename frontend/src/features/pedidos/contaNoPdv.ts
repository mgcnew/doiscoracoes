import { useToast } from '@/components/ui';
import type { Order } from '@/domain/pedidos';
import { comandaHtml, cupomHtml } from '@/domain/impressao';
import { imprimirHtml } from '@/lib/imprimir';
import { services } from '@/services';

/**
 * INT-005 (c): no PDV da loja, a conta sai na bobina do próprio aparelho; quem recebe é o caixa.
 * Mesa: marca que pediu a conta (MES-002) e imprime a pré-conta aqui, não na Celark.
 */
export async function imprimirPreContaAqui(mesa: number): Promise<void> {
  const pre = await services.pedidos.pedirConta(mesa, { imprimirAqui: true });
  if (pre) await imprimirHtml(comandaHtml('pre_conta', pre), `Pré-conta Mesa ${mesa}`);
}

/** Balcão, retirada e o cupom do delivery despachado pelo PDV: o cupom do cliente, montado pelo servidor. */
export async function imprimirContaAqui(numero: number): Promise<void> {
  const conta = await services.contas.doPedido(numero);
  await imprimirHtml(cupomHtml(await services.contas.cupom(conta.ref), `${window.location.origin}/cardapio`), `Conta ${conta.titulo}`);
}

/** A conta do pedido no PDV, com o aviso na tela: a pré-conta na mesa, o cupom nos outros. */
export function useImprimirConta() {
  const toast = useToast();
  return async (o: Order) => {
    try {
      if (o.tipo === 'mesa' && o.mesa != null) await imprimirPreContaAqui(o.mesa);
      else await imprimirContaAqui(o.id);
      toast.show({ message: `Conta ${o.tipo === 'mesa' ? `da mesa ${o.mesa}` : `do pedido #${o.id}`} impressa. O cliente paga no caixa.` });
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível imprimir a conta. Tente de novo.' });
    }
  };
}
