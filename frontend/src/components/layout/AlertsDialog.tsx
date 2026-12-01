import { useCallback } from 'react';
import { Link } from 'react-router';
import { Icon, LoadingRows, Modal, ToneIcon } from '@/components/ui';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';

/** Avisos do sino: os mesmos itens de "Precisa de atenção" do painel. */
export function AlertsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const load = useCallback(() => services.painel.getPainel(), []);
  const res = useResource(load);
  return (
    <Modal open={open} onClose={onClose} title="Avisos" width={440}>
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
