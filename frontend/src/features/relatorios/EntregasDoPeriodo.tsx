import { useCallback, useState } from 'react';
import { Card, ErrorState, Icon, LoadingRows, SearchField, SelectField } from '@/components/ui';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import type { PeriodoRel } from '@/domain/relatorios';
import { brl } from '@/lib/format';
import { combina } from '@/lib/busca';
import { cx } from '@/lib/cx';

const FUSO = 'America/Sao_Paulo';
const quando = (iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(', ', ' ').replace(':', 'h');
const hora = (iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(':', 'h');
const ETAPA: Record<string, string> = { entrega: 'Na rua', concluido: 'Entregue', cancelado: 'Cancelado', pronto: 'Voltou, esperando sair', recusado: 'Recusado' };

/**
 * REL-007 (f): cada entrega do período, com busca pelo cliente ou número do pedido (o do cupom),
 * filtro por entregador e todos que levaram, na ordem; tocar abre a história da entrega.
 */
export function EntregasDoPeriodo({ periodo, entregador, onEntregador }: { periodo: PeriodoRel; entregador: string; onEntregador: (nome: string) => void }) {
  const load = useCallback(() => services.relatorios.entregas(periodo), [periodo]);
  const res = useResource(load);
  const [busca, setBusca] = useState('');
  const [aberta, setAberta] = useState<string | null>(null);

  if (res.status === 'loading')
    return (
      <Card className="p-5">
        <LoadingRows rows={4} />
      </Card>
    );
  if (res.status === 'error') return <ErrorState title="As entregas do período não carregaram" onRetry={res.reload} />;

  const termo = busca.trim().replace(/^#/, '');
  const nomes = [...new Set(res.data.flatMap((e) => e.levaram))].sort();
  const lista = res.data.filter((e) => (!entregador || e.levaram.includes(entregador)) && (!termo || String(e.numero).includes(termo) || combina(e.cliente ?? '', termo)));

  return (
    <Card as="section" aria-labelledby="en-t" className="flex flex-col gap-3 px-4 py-[18px] md:px-5">
      <div className="flex flex-col gap-0.5">
        <h2 id="en-t" className="m-0 text-16 font-semibold">
          Entregas do período
        </h2>
        <p className="m-0 text-13 text-support">
          {lista.length} {lista.length === 1 ? 'entrega' : 'entregas'}. Se o pedido voltou ou passou para outro entregador, aparecem todos que levaram. Toque para ver a história da entrega.
        </p>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-[minmax(220px,2fr)_minmax(160px,1fr)] print:hidden">
        <SearchField label="Buscar pelo cliente ou número do pedido" placeholder="Nome do cliente ou número do cupom" value={busca} onChange={(e) => setBusca(e.target.value)} wrapperClassName="self-end" />
        <SelectField label="Entregador" value={entregador} onChange={(e) => onEntregador(e.target.value)} options={[{ value: '', label: 'Todos' }, ...nomes.map((n) => ({ value: n, label: n }))]} />
      </div>
      <ul aria-label="Entregas" className="m-0 list-none p-0">
        {lista.length === 0 && <li className="border-t border-line-3 py-6 text-center text-14 text-meta">Nenhuma entrega com estes filtros.</li>}
        {lista.map((e) => {
          const aqui = aberta === e.id;
          return (
            <li key={e.id} className="border-t border-line-3">
              <button
                type="button"
                aria-expanded={aqui}
                onClick={() => setAberta(aqui ? null : e.id)}
                className="grid w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-0.5 border-0 bg-transparent px-1 py-2.5 text-left text-14 text-ink hover:bg-subtle lg:grid-cols-[96px_minmax(140px,1.2fr)_minmax(160px,1.6fr)_minmax(140px,1.2fr)_80px_20px]"
              >
                <span className="text-13 text-meta tabular-nums lg:text-14 lg:text-body">{quando(e.saiuEm ?? e.feitoEm)}</span>
                <span className="text-right font-semibold lg:order-4 lg:text-left">{e.levaram.join(' → ') || '—'}</span>
                <span className="font-semibold lg:order-2">
                  #{e.numero} <span className="font-normal text-body">· {e.cliente ?? 'sem nome'}</span>
                </span>
                <span className="text-right text-13 text-support lg:order-5 lg:text-14">{e.minutos === null ? ETAPA[e.etapa] ?? e.etapa : `${e.minutos} min`}</span>
                <span className="col-span-2 truncate text-13 text-body lg:order-3 lg:col-span-1 lg:text-14">{e.endereco ?? '—'}</span>
                <Icon name="chevronBaixo" size={18} className={cx('text-meta max-lg:hidden lg:order-6', aqui && 'rotate-180')} />
              </button>
              {aqui && (
                <div className="mb-3 flex flex-col gap-1.5 rounded-12 bg-subtle px-3 py-2.5 text-14">
                  <ol aria-label={`História da entrega #${e.numero}`} className="m-0 flex list-none flex-col gap-1 p-0">
                    {e.historico.map((h, k) => (
                      <li key={k} className="grid grid-cols-[52px_1fr] gap-2">
                        <span className="text-13 text-meta tabular-nums">{hora(h.em)}</span>
                        <span>{h.texto}</span>
                      </li>
                    ))}
                  </ol>
                  <span className="border-t border-line-2 pt-1.5 text-13 text-body">
                    Pedido feito às {hora(e.feitoEm)} · total {brl(e.total)} · taxa de entrega {brl(e.taxa)} · remuneração {brl(e.remuneracao)}
                  </span>
                  <span className="text-13 text-body">
                    {e.pagamento.length ? `Pago: ${e.pagamento.map((p) => `${p.meio} ${brl(p.valor)}`).join(', ')}` : `Combinado: ${e.pagamentoCombinado ?? '—'}`}
                  </span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
