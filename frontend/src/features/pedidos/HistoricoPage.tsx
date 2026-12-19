import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Card, Chips, buttonClasses, ErrorState, FiltroResponsivo, LoadingRows, Modal, SearchField, useToast } from '@/components/ui';
import { Page } from '@/components/layout/Page';
import { useResource } from '@/hooks/useResource';
import { useOrders } from '@/hooks/useOrders';
import { hojeDdMmAaaa } from '@/lib/date';
import { services } from '@/services';
import type { HistoryEntry, TypeFilter } from '@/domain/pedidos';
import { brl } from '@/lib/format';
import { cx } from '@/lib/cx';
import { combina } from '@/lib/busca';

const SIT_LABEL = { concluido: 'Concluído', recusado: 'Recusado', cancelado: 'Cancelado', mesa_aberta: 'Mesa aberta' } as const;
const SIT_CLS = { concluido: 'bg-ok-bg text-ok-ink', recusado: 'bg-bad-bg text-bad-ink', cancelado: 'bg-bad-bg text-bad-ink', mesa_aberta: 'bg-info-bg text-info-ink' } as const;

const TIPOS: Array<{ value: TypeFilter; label: string }> = [
  { value: 'todos', label: 'Todos' },
  { value: 'mesa', label: 'Mesa' },
  { value: 'balcao', label: 'Balcão' },
  { value: 'delivery', label: 'Delivery' },
];

export function HistoricoPage() {
  const hoje = hojeDdMmAaaa().split('/').reverse().join('-');
  const [escolhida, selecionar] = useState('');
  const data = escolhida || hoje;
  const ontem = new Date(Date.parse(hoje) - 86400000).toISOString().slice(0, 10);
  const load = useCallback(async () => ({ ...await services.pedidos.history(data), data }), [data]);
  const res = useResource(load);
  const live = useOrders();
  const { reload } = res;
  useEffect(() => {
    const atualizar = () => { if (!document.hidden) reload(); };
    window.addEventListener('focus', atualizar);
    const timer = window.setInterval(atualizar, 60000);
    return () => { window.removeEventListener('focus', atualizar); window.clearInterval(timer); };
  }, [reload]);
  const [f, setF] = useState<TypeFilter>('todos');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<number | null>(null);
  // Celular: o detalhe abre numa folha ao tocar no pedido.
  const [aberto, setAberto] = useState(false);

  // Pedidos encerrados nesta sessão (concluídos/recusados no quadro) entram no topo.
  const all = useMemo<HistoryEntry[]>(() => {
    const pedidos = res.data?.pedidos ?? [];
    if (data !== hoje) return pedidos;
    const closed: HistoryEntry[] = live
      .filter((o) => o.stage === 'concluido' || o.stage === 'recusado' || o.stage === 'cancelado')
      .map((o) => ({
        id: o.id,
        hora: o.hora,
        tipo: o.tipo,
        onde: o.onde,
        quem: o.quem,
        pag: o.pag,
        total: o.total,
        situacao: o.stage === 'recusado' ? 'recusado' : o.stage === 'cancelado' ? 'cancelado' : 'concluido',
        itens: o.itens.map((i) => ({ descricao: `${i.q > 1 ? i.q + ' ' : ''}${i.nome}`, valor: i.preco ? brl(i.preco * i.q) : '' })),
        timeline: o.timeline,
      }));
    const ids = new Set(pedidos.map(p => p.id));
    return [...closed.filter(p => !ids.has(p.id)), ...pedidos];
  }, [live, res.data, data, hoje]);

  if (res.status === 'loading' || (res.status === 'ready' && res.data.data !== data)) return <Page><Card className="esqueleto-atrasado p-5"><LoadingRows label="Carregando histórico" /></Card></Page>;
  if (res.status === 'error') return <Page><ErrorState title="O histórico não carregou" onRetry={res.reload} /></Page>;

  const t = q.trim().toLowerCase().replace(/^#/, '');
  const telefone = /^[\d() +.-]+$/.test(t) ? t.replace(/\D/g, '') : '';
  const list = all.filter((o) => (f === 'todos' || o.tipo === f) && (!t || [String(o.id), o.quem, o.onde, o.cliente ?? ''].some((v) => combina(v, t)) || (telefone && o.tel?.replace(/\D/g, '').includes(telefone))));
  const d = list.find((o) => o.id === sel) ?? list[0];

  const mudarData = (valor: string) => {
    if (!valor || valor > hoje || valor === data) return;
    selecionar(valor === hoje ? '' : valor);
    setSel(null);
    setAberto(false);
  };
  const semPedidos = all.length === 0 ? 'Nenhum pedido encerrado nesta data.' : 'Nenhum pedido encontrado.';

  return (
    <Page className="xl:px-8 xl:pb-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <Link to="/pedidos" className="tap text-14 font-semibold no-underline">
            Pedidos
          </Link>
          <h1 className="m-0 font-display text-24 font-semibold md:text-30">Histórico de pedidos</h1>
        </div>
        <SearchField label="Buscar pedido" placeholder="Número, cliente ou telefone" value={q} onChange={(e) => setQ(e.target.value)} wrapperClassName="w-full sm:w-[300px]" />
      </header>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex max-w-full flex-wrap items-center gap-2">
          <input type="date" aria-label="Data dos pedidos" value={data} max={hoje}
            onChange={e => mudarData(e.target.value)}
            onClick={e => { try { e.currentTarget.showPicker?.(); } catch { /* O seletor nativo continua disponível. */ } }}
            className="h-11 min-w-0 rounded-10 border border-line bg-surface px-2 text-15 font-semibold text-ink" />
          {[['Hoje', hoje], ['Ontem', ontem]].map(([rotulo, dia]) => (
            <button type="button" key={rotulo} aria-pressed={data === dia} onClick={() => mudarData(dia ?? hoje)}
              className={cx('min-h-11 rounded-10 px-3 text-14 font-semibold', data === dia ? 'bg-ink text-white' : 'border border-line bg-surface text-ink')}>
              {rotulo}
            </button>
          ))}
        </div>
        <FiltroResponsivo label="Tipo" value={f} onChange={setF} options={TIPOS} className="flex-1">
          <Chips label="Tipo" size="md" value={f} onChange={setF} options={TIPOS} />
        </FiltroResponsivo>
        <span className="text-14 text-body">
          {list.length} pedidos mostrados de {Math.max(res.data.totalNoDia, all.length)} no dia
        </span>
      </div>
      <p className="m-0 text-13 text-support">Pedidos concluídos, recusados e cancelados pela data de abertura. O total do dia inclui os que ainda estão em andamento.</p>
      {/* Celular: um cartão por pedido; o detalhe abre por cima. */}
      <Card as="section" aria-label="Pedidos do dia" className="px-4 py-1 md:hidden">
        {list.length === 0 && <p className="m-0 py-8 text-center text-meta">{semPedidos}</p>}
        <ul className="m-0 list-none p-0">
          {list.map((o) => (
            <li key={o.id} className="border-b border-line-3 last:border-b-0">
              <button
                type="button"
                onClick={() => {
                  setSel(o.id);
                  setAberto(true);
                }}
                className="flex w-full items-center gap-3 border-0 bg-transparent py-3 text-left text-ink"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-baseline gap-2">
                    <strong className="font-bold">#{o.id}</strong>
                    <span className="truncate font-medium">{o.onde}</span>
                  </span>
                  <span className="truncate text-13 text-meta">
                    {o.hora} · {o.quem} · {o.pag}
                  </span>
                </span>
                <span className="flex flex-none flex-col items-end gap-1">
                  <strong className="font-bold tabular-nums">{brl(o.total)}</strong>
                  <span className={cx('rounded-full px-2 py-0.5 text-12 font-semibold whitespace-nowrap', SIT_CLS[o.situacao])}>{SIT_LABEL[o.situacao]}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
      {d && aberto && (
        <Modal open onClose={() => setAberto(false)} title={`Pedido #${d.id}`} subtitle={`${d.onde}, ${d.quem}`} variant="sheet">
          <DetalheHistorico d={d} />
        </Modal>
      )}
      <div className="flex flex-wrap items-start gap-5 max-md:hidden">
        <Card as="section" className="min-w-0 flex-[2_1_560px] overflow-x-auto px-3 py-1.5">
          <table className="w-full min-w-[620px] border-collapse text-14">
            <thead>
              <tr>
                {['Pedido', 'Hora', 'Onde e quem', 'Pagamento', 'Total', 'Situação'].map((h) => (
                  <th key={h} scope="col" className={cx('border-b border-line-2 px-2 py-3 text-13 font-semibold text-meta', h === 'Total' ? 'text-right' : 'text-left')}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-meta">
                    {semPedidos}
                  </td>
                </tr>
              )}
              {list.map((o) => (
                <tr key={o.id} className={cx('hover:bg-[#FBF9F8]', o.id === d?.id && 'bg-[#FBF3F3]')}>
                  <td className="border-b border-line-3 px-2 py-2.5">
                    <button
                      type="button"
                      aria-pressed={o.id === d?.id}
                      onClick={() => setSel(o.id)}
                      className="min-h-11 border-0 bg-transparent p-0 font-bold text-ink underline underline-offset-[3px]"
                    >
                      #{o.id}
                    </button>
                  </td>
                  <td className="border-b border-line-3 px-2 py-2.5 text-body">{o.hora}</td>
                  <td className="border-b border-line-3 px-2 py-2.5">
                    <span className="flex flex-col">
                      <span className="font-medium">{o.onde}</span>
                      <span className="text-13 text-meta">{o.quem}</span>
                    </span>
                  </td>
                  <td className="border-b border-line-3 px-2 py-2.5 text-body">{o.pag}</td>
                  <td className="border-b border-line-3 px-2 py-2.5 text-right font-bold whitespace-nowrap tabular-nums">{brl(o.total)}</td>
                  <td className="border-b border-line-3 px-2 py-2.5">
                    <span className={cx('inline-flex rounded-full px-2.5 py-[3px] text-13 font-semibold whitespace-nowrap', SIT_CLS[o.situacao])}>{SIT_LABEL[o.situacao]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        {d && (
          <Card as="aside" aria-labelledby="dt-t" className="flex w-full flex-[1_1_300px] flex-col gap-3 p-5 md:max-w-[380px]">
            <div className="flex items-baseline justify-between">
              <h2 id="dt-t" className="m-0 text-18 font-semibold">
                Pedido #{d.id}
              </h2>
              <span className={cx('inline-flex rounded-full px-2.5 py-[3px] text-13 font-semibold', SIT_CLS[d.situacao])}>{SIT_LABEL[d.situacao]}</span>
            </div>
            <span className="text-14 text-body">
              {d.onde}, {d.quem}
            </span>
            <DetalheHistorico d={d} />
          </Card>
        )}
      </div>
    </Page>
  );
}

/** Itens, total, linha do tempo e reimpressão: o mesmo no painel do desktop e na folha do celular. */
function DetalheHistorico({ d }: { d: HistoryEntry }) {
  const toast = useToast();
  const navigate = useNavigate();
  // PED-002 (d): balcão ou retirada concluído por engano volta para Pronto. Mesa reabre pela comanda; delivery, não.
  const reabrir = async () => {
    try {
      await services.pedidos.update(d.id, { stage: 'pronto' });
      toast.show({ message: `Pedido #${d.id} reaberto: está em Pronto no quadro.` });
      navigate(`/pedidos?pedido=${d.id}`);
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível reabrir.' });
    }
  };
  return (
    <>
            <div className="flex flex-col border-t border-line-2">
              {d.itens.map((i, k) => (
                <div key={k} className="flex justify-between gap-2 border-b border-hover py-1.5 text-14">
                  <span>{i.descricao}</span>
                  <span>{i.valor}</span>
                </div>
              ))}
              <div className="flex justify-between py-2">
                <strong className="font-semibold">Total</strong>
                <strong className="font-bold">{brl(d.total)}</strong>
              </div>
            </div>
            <span className="text-13 font-semibold text-meta">Linha do tempo</span>
            <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
              {d.timeline.map((e, k) => (
                <li key={k} className="flex gap-2.5 text-14">
                  <span className="w-[46px] flex-none text-meta">{e.hora}</span>
                  <span>{e.evento}</span>
                </li>
              ))}
            </ol>
            {/* UX-28: a conta do pedido tem o cupom do cliente para imprimir e as devoluções. */}
            {d.situacao !== 'recusado' && (
              <Link to={`/pedidos/${d.id}/pagamento`} className={buttonClasses('secondary', 'md', true, 'h-11')}>
                Ver a conta e imprimir o cupom
              </Link>
            )}
            {d.situacao === 'concluido' && d.tipo === 'balcao' && (
              <button type="button" onClick={() => void reabrir()} className="h-11 rounded-12 border border-field bg-surface font-semibold text-ink hover:bg-hover">
                Reabrir pedido
              </button>
            )}
    </>
  );
}
