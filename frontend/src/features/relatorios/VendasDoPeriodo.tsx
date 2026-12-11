import { useCallback, useState } from 'react';
import { Button, Card, Checkbox, ErrorState, Icon, LoadingRows, SearchField, SelectField } from '@/components/ui';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { NOME_DO_CANAL, ondeFoi, vendasCsv, type PeriodoRel, type VendaDetalhada } from '@/domain/relatorios';
import { brl } from '@/lib/format';
import { combina } from '@/lib/busca';
import { downloadText } from '@/lib/download';
import { cx } from '@/lib/cx';

const quando = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(', ', ' ').replace(':', 'h');
const TURNO: Record<VendaDetalhada['turno'], string> = { almoco: 'Almoço', noite: 'Noite', fora: 'Fora do horário' };
const qtd = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

/**
 * REL-007: cada venda do período (a mesa, uma conta só), com filtros por onde, turno e forma de
 * pagamento e busca por número ou cliente; tocar abre os itens. Cancelados à parte e o vendido
 * de cada produto.
 */
export function VendasDoPeriodo({ periodo, mostrar }: { periodo: PeriodoRel; mostrar: 'vendas' | 'produtos' }) {
  const load = useCallback(() => services.relatorios.vendasDetalhadas(periodo), [periodo]);
  const res = useResource(load);
  const [busca, setBusca] = useState('');
  const [canal, setCanal] = useState('');
  const [turno, setTurno] = useState('');
  const [meio, setMeio] = useState('');
  const [cancelados, setCancelados] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);
  const [categoria, setCategoria] = useState('');

  if (res.status === 'loading')
    return (
      <Card className="p-5">
        <LoadingRows rows={4} />
      </Card>
    );
  if (res.status === 'error') return <ErrorState title="As vendas do período não carregaram" onRetry={res.reload} />;

  const { vendas, produtos } = res.data;
  const termo = busca.trim().replace(/^#/, '');
  const lista = vendas.filter(
    (v) =>
      (!canal || v.canal === canal) &&
      (!turno || v.turno === turno) &&
      (!meio || v.pagamentos.some((p) => p.meio === meio)) &&
      (!termo || v.numeros.some((n) => String(n).includes(termo)) || combina(v.cliente ?? '', termo)),
  );
  const listaCancelados = res.data.cancelados.filter((c) => (!canal || c.canal === canal) && (!termo || String(c.numero).includes(termo) || combina(c.cliente ?? '', termo)));
  const meios = [...new Set(vendas.flatMap((v) => v.pagamentos.map((p) => p.meio)))].sort();
  const categorias = [...new Set(produtos.map((p) => p.categoria))].sort();
  const produtosVistos = produtos.filter((p) => !categoria || p.categoria === categoria);
  const total = lista.reduce((t, v) => t + v.valor, 0);

  if (mostrar === 'vendas')
    return (
      <Card as="section" aria-labelledby="vd-t" className="flex flex-col gap-3 px-4 py-[18px] md:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 id="vd-t" className="m-0 text-16 font-semibold">
              Vendas do período
            </h2>
            <p className="m-0 text-13 text-support">
              {lista.length} {lista.length === 1 ? 'venda' : 'vendas'}, {brl(total)}. A mesa aparece como uma conta só; toque numa venda para ver os itens.
            </p>
          </div>
          <Button size="sm" icon="baixar" onClick={() => downloadText(`vendas-${periodo.de}-a-${periodo.ate}.csv`, vendasCsv(lista))} className="print:hidden">
            Baixar lista
          </Button>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(220px,2fr)_repeat(3,minmax(140px,1fr))] print:hidden">
          <SearchField label="Buscar por número ou cliente" placeholder="Número do pedido ou nome do cliente" value={busca} onChange={(e) => setBusca(e.target.value)} wrapperClassName="self-end" />
          <SelectField
            label="Onde"
            value={canal}
            onChange={(e) => setCanal(e.target.value)}
            options={[{ value: '', label: 'Todos' }, ...Object.entries(NOME_DO_CANAL).map(([value, label]) => ({ value, label }))]}
          />
          <SelectField label="Turno" value={turno} onChange={(e) => setTurno(e.target.value)} options={[{ value: '', label: 'Todos' }, ...Object.entries(TURNO).map(([value, label]) => ({ value, label }))]} />
          <SelectField label="Pagamento" value={meio} onChange={(e) => setMeio(e.target.value)} options={[{ value: '', label: 'Todos' }, ...meios.map((m) => ({ value: m, label: m }))]} />
        </div>
        <ul aria-label="Vendas" className="m-0 list-none p-0">
          {lista.length === 0 && <li className="border-t border-line-3 py-6 text-center text-14 text-meta">Nenhuma venda com estes filtros.</li>}
          {lista.map((v) => {
            const aqui = aberta === v.id;
            return (
              <li key={v.id} className="border-t border-line-3">
                <button
                  type="button"
                  aria-expanded={aqui}
                  onClick={() => setAberta(aqui ? null : v.id)}
                  className="grid w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-0.5 border-0 bg-transparent px-1 py-2.5 text-left text-14 text-ink hover:bg-subtle lg:grid-cols-[96px_minmax(110px,1fr)_minmax(120px,1.2fr)_minmax(140px,1.4fr)_110px_20px]"
                >
                  <span className="text-13 text-meta tabular-nums lg:text-14 lg:text-body">{quando(v.em)}</span>
                  <strong className="text-right font-bold tabular-nums lg:order-5">{brl(v.valor)}</strong>
                  <span className="font-semibold lg:order-2">
                    {v.numeros.map((n) => `#${n}`).join(', ')} <span className="font-normal text-body">· {ondeFoi(v)}</span>
                  </span>
                  <span className="text-right text-13 text-support lg:order-4 lg:text-left lg:text-14">{v.pagamentos.map((p) => p.meio).join(', ') || 'Sem pagamento'}</span>
                  <span className="col-span-2 truncate text-13 text-body lg:order-3 lg:col-span-1 lg:text-14">{v.cliente ?? '—'}</span>
                  <Icon name="chevronBaixo" size={18} className={cx('text-meta max-lg:hidden lg:order-6', aqui && 'rotate-180')} />
                </button>
                {aqui && (
                  <div className="mb-3 flex flex-col gap-1.5 rounded-12 bg-subtle px-3 py-2.5 text-14">
                    {v.itens.map((i, k) => (
                      <span key={k} className="flex justify-between gap-3">
                        <span>
                          {qtd(i.quantidade)}× {i.descricao}
                        </span>
                        <span className="tabular-nums">{brl(i.total)}</span>
                      </span>
                    ))}
                    {v.desconto > 0 && (
                      <span className="flex justify-between gap-3 text-body">
                        <span>Desconto</span>
                        <span className="tabular-nums">−{brl(v.desconto)}</span>
                      </span>
                    )}
                    {v.entrega > 0 && (
                      <span className="flex justify-between gap-3 text-body">
                        <span>Taxa de entrega</span>
                        <span className="tabular-nums">{brl(v.entrega)}</span>
                      </span>
                    )}
                    <span className="flex justify-between gap-3 border-t border-line-2 pt-1.5 font-semibold">
                      <span>Total</span>
                      <span className="tabular-nums">{brl(v.valor)}</span>
                    </span>
                    <span className="text-13 text-support">
                      {TURNO[v.turno]} · lançado por {v.atendente ?? '—'}
                      {v.pagamentos.length > 0 && ` · pago: ${v.pagamentos.map((p) => `${p.meio} ${brl(p.valor)}`).join(', ')}`}
                      {v.canal === 'salao' && v.pagamentos.length > 0 && ' (com serviço e gorjeta)'}
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <Checkbox checked={cancelados} onChange={setCancelados} className="print:hidden">
          Mostrar cancelados e recusados ({res.data.cancelados.length})
        </Checkbox>
        {cancelados && (
          <ul aria-label="Cancelados e recusados" className="m-0 list-none p-0">
            {listaCancelados.length === 0 && <li className="border-t border-line-3 py-4 text-center text-14 text-meta">Nenhum cancelado ou recusado.</li>}
            {listaCancelados.map((c) => (
              <li key={c.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-t border-line-3 py-2.5 text-14">
                <span className="flex flex-col">
                  <span className="font-semibold">
                    #{c.numero} · {ondeFoi(c)} {c.cliente && <span className="font-normal text-body">· {c.cliente}</span>}
                  </span>
                  <span className="text-13 text-support">
                    {quando(c.em)} · {c.etapa === 'recusado' ? 'Recusado' : 'Cancelado'}
                    {c.motivo && `: ${c.motivo}`}
                  </span>
                </span>
                <span className="text-body tabular-nums line-through">{brl(c.valor)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    );

  return (
      <Card as="section" aria-labelledby="vp-t" className="flex flex-col gap-2 px-4 py-[18px] md:px-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 id="vp-t" className="m-0 text-16 font-semibold">
              Vendido por produto
            </h2>
            <p className="m-0 text-13 text-support">No meio a meio, cada sabor conta meia pizza.</p>
          </div>
          <SelectField
            label="Categoria"
            value={categoria}
            onChange={(e) => setCategoria(e.target.value)}
            options={[{ value: '', label: 'Todas' }, ...categorias.map((c) => ({ value: c, label: c }))]}
            wrapperClassName="w-[200px] print:hidden"
          />
        </div>
        <table className="w-full border-collapse text-14">
          <thead>
            <tr>
              {['Produto', 'Categoria', 'Quantidade', 'Total'].map((h, i) => (
                <th key={h} scope="col" className={cx('border-b border-line-2 px-2 py-2 text-13 font-semibold text-meta', i > 1 ? 'text-right' : 'text-left', i === 1 && 'max-sm:hidden')}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {produtosVistos.length === 0 && (
              <tr>
                <td colSpan={4} className="py-5 text-center text-meta">
                  Nenhum produto vendido no período.
                </td>
              </tr>
            )}
            {produtosVistos.map((p) => (
              <tr key={`${p.categoria}-${p.produto}`}>
                <td className="border-b border-line-3 px-2 py-2 font-semibold">{p.produto}</td>
                <td className="border-b border-line-3 px-2 py-2 text-body max-sm:hidden">{p.categoria}</td>
                <td className="border-b border-line-3 px-2 py-2 text-right tabular-nums">{qtd(p.quantidade)}</td>
                <td className="border-b border-line-3 px-2 py-2 text-right font-semibold whitespace-nowrap tabular-nums">{brl(p.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
  );
}
