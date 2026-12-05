import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Icon, Modal, TextField, useToast } from '@/components/ui';
import { useUser } from '@/app/session';
import { tem } from '@/domain/user';
import type { AvisosDasMesas as Avisos } from '@/domain/mesaQr';
import { services } from '@/services';
import { brl } from '@/lib/format';
import { cx } from '@/lib/cx';
import { tocarAviso } from '@/lib/som';

const SOM = 'dc.avisos.som';
const somLigado = () => {
  try {
    return localStorage.getItem(SOM) !== '0';
  } catch {
    return true;
  }
};
const ha = (iso: string) => {
  const m = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  return m === 0 ? 'agora' : `há ${m} min`;
};
const VAZIO: Avisos = { chamados: [], pedidos: [] };

/**
 * MES-001: chamados e pedidos feitos pelo QR da mesa, em qualquer tela, para garçons e caixa,
 * com som. O primeiro que toca em "Vou lá" (ou confirma o pedido) assume e o aviso some para os outros.
 */
export function AvisosDasMesas() {
  const user = useUser();
  const atende = tem(user, 'ped_criar') || tem(user, 'cx_proprio');
  return atende ? <Painel podeConfirmar={tem(user, 'ped_criar')} podeRecusar={tem(user, 'ped_cancel')} /> : null;
}

function Painel({ podeConfirmar, podeRecusar }: { podeConfirmar: boolean; podeRecusar: boolean }) {
  const toast = useToast();
  const [avisos, setAvisos] = useState<Avisos>(VAZIO);
  const [som, setSom] = useState(somLigado);
  const [aberto, setAberto] = useState(true);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [recusando, setRecusando] = useState<Avisos['pedidos'][number] | null>(null);
  const vistos = useRef<Set<string> | null>(null);

  const carregar = useCallback(async () => {
    try {
      const a = await services.mesaQr.avisos();
      const ids = [...a.chamados.map((c) => c.id), ...a.pedidos.map((p) => p.id)];
      // Na primeira leitura não toca: só o que chegar depois.
      const novos = vistos.current ? ids.filter((id) => !vistos.current?.has(id)) : [];
      vistos.current = new Set(ids);
      if (novos.length) {
        setAberto(true);
        // O som lido na hora: quem desligou em outra aba também fica em silêncio aqui.
        if (somLigado()) tocarAviso();
      }
      setAvisos(a);
    } catch {
      // Sem conexão: fica o que está na tela.
    }
  }, []);

  // Os avisos chegam pelo mesmo fluxo ao vivo dos pedidos (D-08); a cada 20 s, por garantia.
  useEffect(() => {
    let agendado: ReturnType<typeof setTimeout> | null = null;
    const pedir = () => {
      if (agendado) return;
      agendado = setTimeout(() => {
        agendado = null;
        void carregar();
      }, 300);
    };
    const parar = services.pedidos.subscribe(pedir);
    pedir();
    const t = setInterval(pedir, 20_000);
    return () => {
      parar();
      clearInterval(t);
      if (agendado) clearTimeout(agendado);
    };
  }, [carregar]);

  const agir = async (id: string, f: () => Promise<void>, ok: string) => {
    setOcupado(id);
    try {
      await f();
      toast.show({ message: ok });
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível. Tente de novo.' });
    } finally {
      setOcupado(null);
      await carregar();
    }
  };

  const alternarSom = () => {
    const v = !som;
    setSom(v);
    try {
      localStorage.setItem(SOM, v ? '1' : '0');
    } catch {
      // Sem armazenamento: vale até recarregar.
    }
    if (v) tocarAviso();
  };

  const total = avisos.chamados.length + avisos.pedidos.length;
  if (total === 0) return null;

  return (
    <>
      <section
        aria-label="Avisos das mesas"
        aria-live="polite"
        className="fixed inset-x-3 bottom-[96px] z-40 flex max-h-[70dvh] flex-col overflow-hidden rounded-18 border border-line bg-surface shadow-pop md:inset-x-auto md:right-5 md:bottom-5 md:w-[380px]"
      >
        <header className="flex items-center gap-2 bg-wine px-3.5 py-2.5 text-white">
          <Icon name="sino" size={18} />
          <strong className="flex-1 text-15 font-semibold">
            {total} {total === 1 ? 'aviso das mesas' : 'avisos das mesas'}
          </strong>
          <button type="button" onClick={alternarSom} aria-pressed={som} title={som ? 'Som ligado: tocar para silenciar' : 'Som desligado: tocar para ligar'} className="h-9 rounded-10 border-0 bg-white/15 px-2.5 text-13 font-semibold text-white hover:bg-white/25">
            {som ? 'Som ligado' : 'Sem som'}
          </button>
          <button type="button" onClick={() => setAberto(!aberto)} aria-expanded={aberto} aria-label={aberto ? 'Recolher avisos' : 'Abrir avisos'} className="flex size-9 items-center justify-center rounded-10 border-0 bg-white/15 text-white hover:bg-white/25">
            <Icon name="chevronBaixo" size={18} className={cx('transition-transform', !aberto && 'rotate-180')} />
          </button>
        </header>
        {aberto && (
          <ul className="m-0 flex list-none flex-col overflow-y-auto p-0">
            {avisos.chamados.map((c) => (
              <li key={c.id} className="flex items-center gap-3 border-b border-line-3 px-3.5 py-3 last:border-b-0">
                <span className={cx('flex size-11 flex-none items-center justify-center rounded-12 text-17 font-bold', c.tipo === 'conta' ? 'bg-gold-50 text-gold-ink' : 'bg-wine-50 text-wine')}>{c.mesa}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <strong className="text-15 font-semibold">{c.tipo === 'conta' ? `Mesa ${c.mesa} pediu a conta` : `Mesa ${c.mesa} chamou o garçom`}</strong>
                  <span className="text-13 text-meta">{ha(c.criadoEm)}</span>
                </span>
                <Button size="sm" variant="primary" loading={ocupado === c.id} onClick={() => void agir(c.id, () => services.mesaQr.atender(c.id), `Mesa ${c.mesa}: você assumiu.`)}>
                  Vou lá
                </Button>
              </li>
            ))}
            {avisos.pedidos.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 border-b border-line-3 px-3.5 py-3 last:border-b-0">
                <span className="flex items-center gap-3">
                  <span className="flex size-11 flex-none items-center justify-center rounded-12 bg-info-bg text-17 font-bold text-info-ink">{p.mesa}</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <strong className="text-15 font-semibold">Mesa {p.mesa} pediu pelo QR</strong>
                    <span className="text-13 text-meta">
                      #{p.numero}, {brl(p.total)}, {ha(p.criadoEm)}
                    </span>
                  </span>
                </span>
                <ul className="m-0 flex list-none flex-col gap-0.5 rounded-12 bg-bg px-3 py-2 text-14">
                  {p.itens.map((i, idx) => (
                    <li key={idx}>
                      <strong>{i.quantidade}×</strong> {i.descricao}
                      {i.observacao && <span className="block text-13 text-support">{i.observacao}</span>}
                    </li>
                  ))}
                  {p.observacao && <li className="text-13 text-support">Obs.: {p.observacao}</li>}
                </ul>
                {podeConfirmar && (
                  <span className="flex gap-2">
                    <Button size="sm" variant="primary" className="flex-1" loading={ocupado === p.id} onClick={() => void agir(p.id, () => services.pedidos.update(p.numero, { stage: 'preparo' }), `Pedido #${p.numero} confirmado e enviado para a cozinha.`)}>
                      Confirmar
                    </Button>
                    {podeRecusar && (
                      <Button size="sm" disabled={ocupado === p.id} onClick={() => setRecusando(p)}>
                        Recusar
                      </Button>
                    )}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      {recusando && (
        <Recusar
          pedido={recusando}
          onClose={() => setRecusando(null)}
          onRecusar={(motivo) => {
            const p = recusando;
            setRecusando(null);
            void agir(p.id, () => services.pedidos.refuse(p.numero, motivo), `Pedido #${p.numero} recusado. O cliente vê o aviso no celular.`);
          }}
        />
      )}
    </>
  );
}

function Recusar({ pedido, onClose, onRecusar }: { pedido: Avisos['pedidos'][number]; onClose: () => void; onRecusar: (motivo: string) => void }) {
  const [motivo, setMotivo] = useState('');
  const RAPIDOS = ['Ninguém na mesa pediu', 'Já foi pedido ao garçom', 'Produto acabou'];
  return (
    <Modal
      open
      onClose={onClose}
      variant="dialog"
      width={440}
      title={`Recusar o pedido da mesa ${pedido.mesa}?`}
      footer={
        <>
          <Button onClick={onClose}>Voltar</Button>
          <Button variant="danger" disabled={!motivo.trim()} onClick={() => onRecusar(motivo.trim())}>
            Recusar
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap gap-2">
        {RAPIDOS.map((r) => (
          <button key={r} type="button" aria-pressed={motivo === r} onClick={() => setMotivo(r)} className={cx('h-9 rounded-full border px-3.5 text-14', motivo === r ? 'border-ink bg-ink font-semibold text-white' : 'border-line bg-surface text-ink hover:bg-hover')}>
            {r}
          </button>
        ))}
      </div>
      <TextField label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} hint="O cliente vê que o pedido não foi aceito." />
    </Modal>
  );
}
