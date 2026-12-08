import { useCallback } from 'react';
import { Link } from 'react-router';
import { Icon, LoadingRows, Modal, ToneIcon } from '@/components/ui';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { useAvisos } from '@/lib/avisosStore';

/** Avisos do sino: os mesmos itens de "Precisa de atenção" do painel. */
export function AlertsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const load = useCallback(() => services.painel.getPainel(), []);
  const res = useResource(load);
  // AVI-001 (b, f): os avisos da equipe de hoje neste aparelho, inclusive os que já sumiram da tela.
  const { recentes } = useAvisos();
  const hora = (t: number) => new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(t).replace(':', 'h');
  return (
    <Modal open={open} onClose={onClose} title="Avisos" width={440}>
      {recentes.length > 0 && (
        <section aria-label="Avisos de hoje" className="flex flex-col">
          <h3 className="m-0 mb-1 text-13 font-semibold text-meta">Hoje, neste aparelho</h3>
          {recentes.map((a) => (
            <Link key={a.id} to={a.para} onClick={onClose} className="flex min-h-11 items-center gap-3 border-t border-line-3 py-2.5 text-ink no-underline first-of-type:border-t-0 hover:text-ink">
              <span className="w-[42px] flex-none text-13 text-meta tabular-nums">{hora(a.em)}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-14 font-semibold">{a.titulo}</span>
                <span className="truncate text-13 text-support">{a.detalhe}</span>
              </span>
              <Icon name="chevronDireita" size={18} className="text-icon" />
            </Link>
          ))}
          <h3 className="m-0 mt-3 mb-1 text-13 font-semibold text-meta">Precisa de atenção</h3>
        </section>
      )}
      {res.status === 'loading' && <LoadingRows label="Carregando avisos" />}
      {res.status === 'ready' && (
        <div className="flex flex-col">
          {res.data.alerts.map((al) => (
            <Link
              key={al.title}
              to={al.to}
              onClick={onClose}
              className="flex min-h-11 items-center gap-3 border-t border-line-3 py-3 text-ink no-underline first:border-t-0 hover:text-ink"
            >
              <ToneIcon tone={al.tone} icon={al.icon} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-14 font-semibold">{al.title}</span>
                <span className="text-13 text-support">{al.text}</span>
              </span>
              <Icon name="chevronDireita" size={18} className="text-icon" />
            </Link>
          ))}
        </div>
      )}
    </Modal>
  );
}
