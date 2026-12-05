import { useCallback, useState } from 'react';
import { Button, Modal, useToast } from '@/components/ui';
import { useUser } from '@/app/session';
import { useResource } from '@/hooks/useResource';
import { enderecoDoQr, type CodigoDaMesa } from '@/domain/mesaQr';
import { services } from '@/services';
import { imprimirCartoesQr } from '@/lib/imprimirQr';
import { qrEmSvg } from '@/lib/qr';

const FRASE = 'Aponte a câmera do celular para ver o cardápio, pedir, chamar o garçom ou ver a conta.';
const cartao = (m: CodigoDaMesa) => ({ titulo: `Mesa ${m.mesa}`, texto: FRASE, endereco: enderecoDoQr(m.codigo) });

/**
 * MES-001: o QR fixo de cada mesa, para imprimir. Trocar o QR (foto vazou) invalida o impresso;
 * só os proprietários trocam.
 */
export function QrDasMesas() {
  const user = useUser();
  const toast = useToast();
  const load = useCallback(() => services.mesaQr.codigos(), []);
  const res = useResource(load);
  const [trocando, setTrocando] = useState<CodigoDaMesa | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [vendo, setVendo] = useState<CodigoDaMesa | null>(null);
  const mesas = res.data ?? [];
  const local = /^(localhost|127\.|192\.168\.|10\.)/.test(window.location.hostname);

  const trocar = async () => {
    if (!trocando) return;
    setOcupado(true);
    try {
      const novo = await services.mesaQr.trocarCodigo(trocando.mesa);
      setTrocando(null);
      res.reload();
      toast.show({ message: `QR da mesa ${novo.mesa} trocado. Imprima o novo: o antigo não abre mais.` });
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível trocar.' });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 border-t border-line-2 pt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <span className="flex max-w-[60ch] flex-col gap-0.5">
          <strong className="text-15 font-semibold">QR Code das mesas</strong>
          <span className="text-13 text-support">
            O cliente escaneia e pede, chama o garçom, pede a conta e vê a conta. O pedido só vai para a cozinha depois que alguém da equipe confirma. Cada QR leva a mesa certa: imprima e cole em cada mesa.
          </span>
        </span>
        <Button icon="imprimir" disabled={!mesas.length} onClick={() => imprimirCartoesQr(mesas.map(cartao))}>
          Imprimir todos
        </Button>
      </div>
      {local && (
        <p className="m-0 rounded-12 bg-warn-surface px-3 py-2.5 text-13 text-body">
          Este computador está usando um endereço local ({window.location.host}). Imprima os QR definitivos pelo endereço do servidor, para que abram no celular dos clientes.
        </p>
      )}
      {res.status === 'loading' && <span className="text-14 text-meta">Carregando…</span>}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
        {mesas.map((m) => (
          <div key={m.mesa} className="flex items-center gap-2.5 rounded-14 border border-line bg-surface p-2">
            <button type="button" onClick={() => setVendo(m)} aria-label={`Ver o QR da mesa ${m.mesa}`} className="size-14 flex-none rounded-8 border-0 bg-white p-0 [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: qrEmSvg(enderecoDoQr(m.codigo), { margem: 1 }) }} />
            <span className="flex min-w-0 flex-col">
              <strong className="text-15 font-semibold">Mesa {m.mesa}</strong>
              <button type="button" onClick={() => imprimirCartoesQr([cartao(m)])} className="tap self-start border-0 bg-transparent p-0 text-13 font-semibold text-wine">
                Imprimir
              </button>
              {user.profile === 'proprietario' && (
                <button type="button" onClick={() => setTrocando(m)} className="tap self-start border-0 bg-transparent p-0 text-13 font-semibold text-support">
                  Trocar QR
                </button>
              )}
            </span>
          </div>
        ))}
      </div>

      {vendo && (
        <Modal open onClose={() => setVendo(null)} variant="dialog" width={380} title={`QR da mesa ${vendo.mesa}`} footer={<Button onClick={() => imprimirCartoesQr([cartao(vendo)])}>Imprimir</Button>}>
          <div className="mx-auto w-full max-w-[280px] [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qrEmSvg(enderecoDoQr(vendo.codigo)) }} />
          <p className="m-0 text-center text-13 break-all text-meta">{enderecoDoQr(vendo.codigo)}</p>
        </Modal>
      )}
      {trocando && (
        <Modal
          open
          onClose={() => setTrocando(null)}
          variant="dialog"
          width={440}
          title={`Trocar o QR da mesa ${trocando.mesa}?`}
          footer={
            <>
              <Button onClick={() => setTrocando(null)}>Voltar</Button>
              <Button variant="danger" loading={ocupado} onClick={() => void trocar()}>
                Trocar QR
              </Button>
            </>
          }
        >
          <p className="m-0 text-15 text-body">Use quando a foto do QR circulou fora do restaurante. O QR colado hoje na mesa {trocando.mesa} para de funcionar na hora; imprima e cole o novo.</p>
        </Modal>
      )}
    </div>
  );
}
