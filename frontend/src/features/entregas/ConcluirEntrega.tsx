import { useState } from 'react';
import { Button, Modal, Radio } from '@/components/ui';
import type { PayMethod } from '@/domain/pagamento';
import { brlCentavos } from '@/lib/format';
import { cx } from '@/lib/cx';

/** Como o cliente pagou na porta (FIN-048): com o entregador ou na maquininha que ele levou. */
const COMO_PAGOU: Array<{ meio: PayMethod; label: string; hint: string }> = [
  { meio: 'dinheiro', label: 'Dinheiro', hint: 'Fica com o entregador até ele devolver' },
  { meio: 'pix', label: 'Pix na conta do entregador', hint: 'Fica pendente até ele repassar' },
  { meio: 'credito', label: 'Cartão de crédito na maquininha', hint: 'Não fica com ele' },
  { meio: 'debito', label: 'Cartão de débito na maquininha', hint: 'Não fica com ele' },
];

/**
 * "Entreguei e recebi" (FIN-048): o que faltava receber e como o cliente pagou, e o pedido é
 * concluído. Na tela de Entregas e no quadro de pedidos.
 */
export function ConcluirEntregaModal({ numero, falta, onClose, onConfirm }: { numero: number; falta: number; onClose: () => void; onConfirm: (meio: PayMethod | null) => Promise<unknown> }) {
  const [meio, setMeio] = useState<PayMethod>('dinheiro');
  const [enviando, setEnviando] = useState(false);
  const precisa = falta > 0;
  return (
    <Modal
      open
      onClose={onClose}
      title={`Pedido #${numero} entregue`}
      width={460}
      footer={
        <Button
          variant="primary"
          className="h-12 w-full"
          disabled={enviando}
          onClick={() => {
            setEnviando(true);
            void onConfirm(precisa ? meio : null).finally(() => setEnviando(false));
          }}
        >
          {precisa ? `Recebido ${brlCentavos(falta)}` : 'Confirmar entrega'}
        </Button>
      }
    >
      {precisa ? (
        <div role="radiogroup" aria-label="Como o cliente pagou" className="flex flex-col gap-1.5">
          <span className="text-14 font-semibold">Como o cliente pagou {brlCentavos(falta)}</span>
          {COMO_PAGOU.map((o) => (
            <Radio key={o.meio} name="como-pagou" checked={meio === o.meio} onChange={() => setMeio(o.meio)} className={cx('min-h-14 rounded-12 px-3 py-2', meio === o.meio ? 'border-2 border-wine' : 'border border-line')}>
              <span className="flex flex-col">
                <span className="font-semibold">{o.label}</span>
                <span className="text-13 text-support">{o.hint}</span>
              </span>
            </Radio>
          ))}
          <span className="text-13 text-support">Se o cliente deixou troco ou gorjeta com o entregador, é dele e não entra aqui.</span>
        </div>
      ) : (
        <p className="m-0 text-body">O pedido já estava pago. Nada fica com o entregador.</p>
      )}
    </Modal>
  );
}
