import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { Button, Icon, IconButton, LoadingRows, Modal, ToneIcon, useToast } from '@/components/ui';
import { avisoEscondido, type Alert, type AvisoOculto } from '@/domain/painel';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { useAvisos } from '@/lib/avisosStore';

/** "Amanhã" volta às 8h do dia seguinte, no horário do aparelho. */
const amanha8h = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(8, 0, 0, 0);
  return d.toISOString();
};
const ADIAR = [
  { rotulo: '1 hora', ate: () => new Date(Date.now() + 3600_000).toISOString() },
  { rotulo: '3 horas', ate: () => new Date(Date.now() + 3 * 3600_000).toISOString() },
  { rotulo: 'Amanhã, 8h', ate: amanha8h },
];

/**
 * Avisos do sino: os mesmos itens de "Precisa de atenção" do painel. AVI-002: cada pessoa limpa
 * (some até entrar algo novo no aviso) ou adia (1 h, 3 h ou amanhã às 8h); vale em todos os
 * aparelhos dela. O painel continua mostrando tudo.
 */
export function AlertsDialog({ open, onClose, folgas }: { folgas: import('@/features/funcionarios/useFolgas').Folgas; open: boolean; onClose: () => void }) {
  const load = useCallback(() => services.painel.getPainel(), []);
  const res = useResource(load);
  // AVI-001 (b, f): os avisos da equipe de hoje neste aparelho, inclusive os que já sumiram da tela.
  const { recentes } = useAvisos();
  const hora = (t: number) => new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(t).replace(':', 'h');
  return (
    <Modal open={open} onClose={onClose} title="Avisos" width={440}>
      {folgas.length > 0 && (
        <section aria-label="De folga hoje" className="flex flex-col gap-2 rounded-12 border border-sky-200 bg-sky-50 p-3 text-sky-950">
          <h3 className="m-0 text-15 font-bold">De folga hoje</h3>
          {folgas.map(f => <div key={f.id} className="flex items-center justify-between gap-3 text-14">
            <span className="min-w-0 [overflow-wrap:anywhere]">{f.nome}</span>
            <strong className="shrink-0 rounded-full bg-white px-2 py-1 text-13">{f.periodo}</strong>
          </div>)}
        </section>
      )}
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
      {res.status === 'ready' && <AvisosDoSino alerts={res.data.alerts} inicial={res.data.ocultos ?? []} onClose={onClose} />}
    </Modal>
  );
}

function AvisosDoSino({ alerts, inicial, onClose }: { alerts: Alert[]; inicial: AvisoOculto[]; onClose: () => void }) {
  const toast = useToast();
  const [ocultos, setOcultos] = useState(inicial);
  const [adiando, setAdiando] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const visiveis = alerts.filter((a) => !avisoEscondido(a, ocultos));
  const escondidos = alerts.filter((a) => avisoEscondido(a, ocultos));

  const mudar = async (e: { avisos?: AvisoOculto[]; mostrar?: string[] }, mensagem?: string, desfazer?: string[]) => {
    setOcupado(true);
    try {
      setOcultos(await services.painel.ocultarAvisos(e));
      setAdiando(null);
      if (mensagem) toast.show({ message: mensagem, ...(desfazer && { undo: () => void services.painel.ocultarAvisos({ mostrar: desfazer }).then(setOcultos) }) });
    } catch (err) {
      toast.show({ message: err instanceof Error ? err.message : 'Não foi possível guardar. Tente de novo.' });
    } finally {
      setOcupado(false);
    }
  };
  const oculto = (a: Alert, ate: string | null): AvisoOculto => ({ tipo: a.tipo ?? a.title, itens: a.itens ?? [], ate });

  if (!alerts.length) return <p className="m-0 py-6 text-center text-14 text-meta">Nada precisa de atenção agora.</p>;

  return (
    <div className="flex flex-col">
      {visiveis.length > 1 && (
        <div className="-mt-1 mb-1 flex justify-end">
          <button
            type="button"
            disabled={ocupado}
            onClick={() => void mudar({ avisos: visiveis.map((a) => oculto(a, null)) }, `${visiveis.length} avisos limpos. Voltam se aparecer algo novo.`, visiveis.map((a) => a.tipo ?? a.title))}
            className="min-h-9 rounded-10 border-0 bg-transparent px-2 text-14 font-semibold text-wine hover:bg-wine-50 disabled:opacity-50"
          >
            Limpar tudo
          </button>
        </div>
      )}
      {visiveis.length === 0 && (
        <div className="flex flex-col items-center gap-1 py-6 text-center">
          <span className="flex size-11 items-center justify-center rounded-full bg-ok-bg text-ok-ink">
            <Icon name="ok" size={22} strokeWidth={2.4} />
          </span>
          <span className="text-15 font-semibold">Tudo limpo por aqui.</span>
          <span className="text-13 text-support">Os avisos voltam quando aparecer algo novo ou na hora que você escolheu.</span>
        </div>
      )}
      <ul className="m-0 flex list-none flex-col p-0">
        {visiveis.map((al) => {
          const id = al.tipo ?? al.title;
          return (
            <li key={id} className="flex flex-col border-t border-line-3 py-2 first:border-t-0">
              <div className="flex items-center gap-1">
                <Link to={al.to} onClick={onClose} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 py-1 text-ink no-underline hover:text-ink">
                  <ToneIcon tone={al.tone} icon={al.icon} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-14 font-semibold">{al.title}</span>
                    <span className="text-13 text-support">{al.text}</span>
                  </span>
                </Link>
                <IconButton
                  icon="relogio"
                  label={`Lembrar mais tarde: ${al.title}`}
                  size={40}
                  iconSize={18}
                  aria-expanded={adiando === id}
                  onClick={() => setAdiando(adiando === id ? null : id)}
                  className={adiando === id ? 'bg-chip' : 'border-0'}
                />
                <IconButton
                  icon="ok"
                  label={`Limpar: ${al.title}`}
                  size={40}
                  iconSize={18}
                  disabled={ocupado}
                  onClick={() => void mudar({ avisos: [oculto(al, null)] }, `${al.title}: limpo. Volta se aparecer algo novo.`, [id])}
                  className="border-0"
                />
              </div>
              {adiando === id && (
                <div role="group" aria-label={`Lembrar de ${al.title}`} className="flex flex-wrap items-center gap-1.5 pb-1 pl-[54px]">
                  <span className="text-13 text-support">Lembrar em</span>
                  {ADIAR.map((o) => (
                    <Button key={o.rotulo} size="sm" disabled={ocupado} onClick={() => void mudar({ avisos: [oculto(al, o.ate())] }, `Vou lembrar de ${al.title.toLowerCase()} em ${o.rotulo.toLowerCase()}.`, [id])}>
                      {o.rotulo}
                    </Button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {escondidos.length > 0 && (
        <p className="m-0 mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line-3 pt-3 text-13 text-support">
          {escondidos.length === 1 ? '1 aviso escondido.' : `${escondidos.length} avisos escondidos.`}
          <button
            type="button"
            disabled={ocupado}
            onClick={() => void mudar({ mostrar: escondidos.map((a) => a.tipo ?? a.title) })}
            className="min-h-9 rounded-10 border-0 bg-transparent px-2 font-semibold text-wine hover:bg-wine-50"
          >
            Mostrar de novo
          </button>
        </p>
      )}
    </div>
  );
}

