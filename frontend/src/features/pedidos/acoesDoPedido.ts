import type { IconName } from '@/components/ui';
import { comandaHtml } from '@/domain/impressao';
import type { NextStep, Order } from '@/domain/pedidos';
import { imprimirComandaDoCartao, imprimirHtml } from '@/lib/imprimir';

/** Ação de "Mais opções" do pedido: um botão ou um link para outra tela. */
export interface Extra {
  chave: string;
  rotulo: string;
  icone: IconName;
  acao?: () => void;
  para?: string;
  perigo?: boolean;
}

/** As mesmas opções no cartão do quadro e na linha da tabela. */
export function extrasDoPedido(
  o: Order,
  step: NextStep | null,
  { onAlterar, onCancel, onVoltou, onTrocar, onImprimirConta }: { onAlterar?: () => void; onCancel?: () => void; onVoltou?: () => void; onTrocar?: () => void; onImprimirConta?: () => void },
  pdv = false,
): Extra[] {
  const extras: Extra[] = [];
  // ENT-003: o delivery na rua que não deu certo.
  if (o.tipo === 'delivery' && o.stage === 'entrega') {
    // INT-005 (c): "Voltou sem entregar" mexe no acerto do entregador; no PDV da loja, fica com o caixa.
    if (onVoltou && !pdv) extras.push({ chave: 'voltou', rotulo: 'Voltou sem entregar', icone: 'devolucao', acao: onVoltou });
    if (onTrocar) extras.push({ chave: 'trocar', rotulo: 'Trocar o entregador', icone: 'entregas', acao: onTrocar });
  }
  if (onAlterar) extras.push({ chave: 'alterar', rotulo: 'Alterar o pedido', icone: 'config', acao: onAlterar });
  if (o.tipo === 'mesa' && o.mesa != null) extras.push({ chave: 'mesa', rotulo: 'Abrir a mesa', icone: 'mesas', para: `/mesas/${o.mesa}` });
  // Mesa e balcão (PED-003) recebem pelo pedido; sem repetir quando a ação principal já é receber.
  // INT-005 (c): no PDV da loja, imprime a conta; o cliente paga no caixa.
  if (pdv && o.tipo !== 'delivery' && (o.stage === 'preparo' || o.stage === 'pronto') && !step?.imprimirConta && onImprimirConta)
    extras.push({ chave: 'conta', rotulo: 'Imprimir a conta', icone: 'imprimir', acao: onImprimirConta });
  else if (!pdv && o.tipo !== 'delivery' && (o.stage === 'preparo' || o.stage === 'pronto') && !step?.irPara)
    extras.push({ chave: 'pagar', rotulo: o.falta === 0 ? 'Ver a conta' : 'Receber pagamento', icone: 'dinheiro', para: `/pedidos/${o.id}/pagamento` });
  if (o.stage === 'preparo' || o.stage === 'pronto') extras.push({ chave: 'imprimir', rotulo: 'Reimprimir comanda', icone: 'imprimir', acao: () => void reimprimir(o) });
  if (onCancel) extras.push({ chave: 'cancelar', rotulo: 'Cancelar pedido', icone: 'lixeira', acao: onCancel, perigo: true });
  return extras;
}

/** INT-003: se a comanda não saiu (papel acabou, impressora desligada), imprime de novo pelo quadro. */
export function reimprimir(o: Order, peloCartao = false) {
  return imprimirViaPedido(o, peloCartao, o.stage === 'aguardando' ? 'AGUARDANDO CONFIRMAÇÃO' : 'Reimpressão');
}

export function imprimirViaPedido(o: Order, peloCartao = true, aviso: string | null = null) {
  const itens = o.itens.filter((i) => i.q - (i.cancelados ?? 0) > 0).map((i) => ({ quantidade: i.q - (i.cancelados ?? 0), descricao: i.nome, observacao: i.obs ?? null }));
  const imprimir = peloCartao ? imprimirComandaDoCartao : imprimirHtml;
  return imprimir(comandaHtml('novo', { numero: o.id, onde: o.onde, cliente: o.cliente ?? null, hora: o.hora, itens, observacao: null, aviso }), `Pedido #${o.id}`);
}
