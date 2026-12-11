import { useCallback, useState } from 'react';
import { Button, Card, ErrorState, Segmented, SelectField } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { hojeSP, periodoDoAtalho, toCsv, totalAlmoco, variacao, variacaoTexto, type PeriodoRel, type RelatoriosExtras, type ReportPeriod } from '@/domain/relatorios';
import { brl, int } from '@/lib/format';
import { downloadText } from '@/lib/download';
import { cx } from '@/lib/cx';
import { EsqueletoPagina } from '@/components/ui/Esqueleto';
import { corDoMeio } from '@/domain/painel';
import { EscolherPeriodo } from './EscolherPeriodo';
import { VendasDoPeriodo } from './VendasDoPeriodo';
import { CaixaAberto } from './CaixaAberto';
import { EntregasDoPeriodo } from './EntregasDoPeriodo';
import { LogsDoPeriodo } from './LogsDoPeriodo';
import { useUser } from '@/app/session';

/** Relatórios (artboard desktop 1440). REL-007: tudo no período escolhido, com o detalhe de cada venda. */
export function RelatoriosPage() {
  const [periodo, setPeriodo] = useState<PeriodoRel>(() => periodoDoAtalho('semana', hojeSP()));
  const load = useCallback(() => services.relatorios.periodo(periodo), [periodo]);
  const res = useResource(load);

  if (res.status === 'loading' && !res.data)
    return <EsqueletoPagina formato="cartoes" titulo="Relatórios" />;
  if (res.status === 'error')
    return (
      <Page>
        <ErrorState title="Os relatórios não carregaram" onRetry={res.reload} />
      </Page>
    );
  return <Relatorio p={res.data} periodo={periodo} onPeriodo={setPeriodo} />;
}

type Aba = 'vendas' | 'caixa' | 'entregadores' | 'servico' | 'logs';
/** Partes da aba Vendas, uma de cada vez (para não aparecer tudo junto). */
type ParteVendas = 'resumo' | 'vendas' | 'produtos';
const PARTES: Array<{ value: ParteVendas; label: string }> = [
  { value: 'resumo', label: 'Resumo' },
  { value: 'vendas', label: 'Venda por venda' },
  { value: 'produtos', label: 'Por produto' },
];

const ABAS: Array<{ value: Aba; label: string }> = [
  { value: 'vendas', label: 'Vendas' },
  { value: 'caixa', label: 'Caixa' },
  { value: 'entregadores', label: 'Entregadores' },
  { value: 'servico', label: 'Serviço e gorjeta' },
  // LOG-001: só os proprietários veem.
  { value: 'logs', label: 'Logs' },
];

function Relatorio({ p, periodo, onPeriodo }: { p: ReportPeriod; periodo: PeriodoRel; onPeriodo: (p: PeriodoRel) => void }) {
  const [aba, setAba] = useState<Aba>('vendas');
  const [parte, setParte] = useState<ParteVendas>('resumo');
  const dono = useUser().profile === 'proprietario';
  const abas = ABAS.filter((a) => a.value !== 'logs' || dono);
  const recebido = p.recebido ?? p.fat - p.aberto;
  const max = Math.max(...p.rows.map((r) => r[3]));
  const alm = totalAlmoco(p);
  const rt = p.receb.reduce((t, r) => t + r[1], 0);
  const v = variacao(p.fat, p.prev);

  const cards = [
    { label: 'Faturamento', value: brl(p.fat), help: p.prev ? `${variacaoTexto(v)} sobre ${p.prevLabel}. É o total vendido.` : 'É o total vendido.' },
    {
      label: 'Recebido',
      value: brl(recebido),
      help:
        p.recebido !== undefined
          ? 'Pagamentos confirmados no período, inclusive fiado recebido'
          : p.aberto
            ? `${brl(p.aberto)} ainda em pedidos abertos`
            : 'Todas as vendas já foram pagas',
    },
    { label: 'Despesas registradas', value: brl(p.desp), help: 'Lançadas no sistema, pagas ou não' },
  ];

  return (
    <Page className="xl:px-9 xl:pb-10 print:p-0">
      <PageHeader
        title="Relatórios"
        description={p.sub}
        actions={
          <div className="flex flex-wrap items-center gap-2.5 print:hidden">
            <EscolherPeriodo periodo={periodo} onPeriodo={onPeriodo} />
            <Button icon="baixar" onClick={() => window.print()}>
              Baixar PDF
            </Button>
            <Button onClick={() => downloadText(`relatorio-${periodo.de}-a-${periodo.ate}.csv`, toCsv(p))}>Baixar planilha</Button>
          </div>
        }
      />
      {p.extras && (
        <div className="print:hidden">
          <div className="max-md:hidden">
            <Segmented label="Relatório" value={aba} onChange={setAba} options={abas} />
          </div>
          <SelectField label="Relatório" value={aba} onChange={(e) => setAba(e.target.value as Aba)} options={abas.map((a) => ({ value: a.value, label: String(a.label) }))} wrapperClassName="md:hidden" />
        </div>
      )}
      {aba === 'vendas' && (
        <div className="print:hidden">
          <div className="max-md:hidden">
            <Segmented label="Parte das vendas" value={parte} onChange={setParte} options={PARTES} className="w-max" />
          </div>
          <SelectField label="Ver" value={parte} onChange={(e) => setParte(e.target.value as ParteVendas)} options={PARTES} wrapperClassName="md:hidden" />
        </div>
      )}
      {aba === 'logs' && dono ? (
        <LogsDoPeriodo key={`${periodo.de}-${periodo.ate}`} periodo={periodo} />
      ) : aba !== 'vendas' && aba !== 'logs' && p.extras ? (
        <Extras aba={aba} x={p.extras} periodo={periodo} />
      ) : parte === 'vendas' ? (
        <VendasDoPeriodo periodo={periodo} mostrar="vendas" />
      ) : parte === 'produtos' ? (
        <>
          <Card as="section" aria-labelledby="tp-t" className="flex flex-col px-5 py-[18px]">
            <h2 id="tp-t" className="m-0 mb-1.5 text-16 font-semibold">
              Mais vendidos
            </h2>
            {p.top.length === 0 && <p className="m-0 text-14 text-meta">Nenhuma venda concluída no período.</p>}
            {p.top.map(([nome, qtd, valor], i) => (
              <div key={nome} className="flex items-center gap-3 border-t border-line-3 py-2">
                <span className="w-[22px] text-right text-13 text-meta">{i + 1}</span>
                <span className="flex flex-1 flex-col">
                  <span className="text-14 font-semibold">{nome}</span>
                  <span className="text-13 text-meta">{int(qtd)} vendidos</span>
                </span>
                <strong className="text-14 font-semibold">{brl(valor)}</strong>
              </div>
            ))}
          </Card>
          <VendasDoPeriodo periodo={periodo} mostrar="produtos" />
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5 md:gap-3 md:[grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
            {cards.map((c) => (
              <Card key={c.label} className="flex flex-col gap-1 px-3.5 py-3 md:px-[18px] md:py-4">
                <span className="text-13 font-semibold text-body md:text-14">{c.label}</span>
                <strong className="font-display text-20 leading-[1.1] font-semibold tabular-nums md:text-30">{c.value}</strong>
                <span className="text-13 text-support max-md:hidden">{c.help}</span>
              </Card>
            ))}
            <div className="flex flex-col gap-1 rounded-16 border-[1.5px] border-dashed border-est-line bg-est-bg px-3.5 py-3 md:px-[18px] md:py-4">
              <span className="text-13 font-semibold text-body md:text-14">Resultado gerencial</span>
              <strong className="font-display text-20 leading-[1.1] font-semibold tabular-nums md:text-30">{brl(p.fat - p.desp)}</strong>
              <span className="text-13 text-support max-md:hidden">Faturamento menos despesas registradas. Não é lucro nem saldo.</span>
            </div>
          </div>
          <div className="flex flex-wrap items-start gap-5">
            <Card as="section" aria-labelledby="tb-t" className="flex min-w-0 flex-[2_1_560px] flex-col gap-2 px-4 py-[18px] md:px-5">
              <h2 id="tb-t" className="m-0 text-16 font-semibold">
                {p.tableTitle}
              </h2>
              {/* Celular: uma linha por dia (ou mês), com pedidos, faturamento e a barra de comparação. */}
              <ul className="m-0 list-none p-0 md:hidden">
                {p.rows.map(([label, ped, , tot]) => (
                  <li key={label} className="flex flex-col gap-1.5 border-t border-line-3 py-2.5">
                    <span className="flex items-baseline justify-between gap-2 text-14">
                      <span className="font-semibold">{label}</span>
                      <strong className="font-bold tabular-nums">{brl(tot)}</strong>
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="h-1.5 flex-1 rounded-[3px] bg-bar-bg">
                        <span className="block h-1.5 rounded-[3px] bg-wine" style={{ width: `${max > 0 ? ((tot / max) * 100).toFixed(1) : 0}%` }} />
                      </span>
                      <span className="w-[84px] text-right text-13 text-meta tabular-nums">{int(ped)} pedidos</span>
                    </span>
                  </li>
                ))}
                <li className="flex items-baseline justify-between gap-2 border-t border-line-2 pt-3 text-14">
                  <span className="font-bold">Total, {int(p.pedidos)} pedidos</span>
                  <strong className="font-bold tabular-nums">{brl(p.fat)}</strong>
                </li>
              </ul>
              <div className="overflow-x-auto max-md:hidden">
                <table className="w-full min-w-[560px] border-collapse text-14">
                  <thead>
                    <tr>
                      {[p.colLabel, 'Pedidos', 'Almoço', 'Noite', 'Faturamento'].map((h, i) => (
                        <th
                          key={h}
                          scope="col"
                          className={cx('border-b border-line-2 px-2 py-2.5 text-13 font-semibold text-meta', i === 0 ? 'text-left' : 'text-right')}
                        >
                          {h}
                        </th>
                      ))}
                      <th scope="col" className="relative w-[26%] border-b border-line-2 px-2 py-2.5">
                        <span className="sr-only">Comparação</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.rows.map(([label, ped, a, tot]) => (
                      <tr key={label}>
                        <th scope="row" className="border-b border-line-3 px-2 py-2.5 text-left font-semibold">
                          {label}
                        </th>
                        <td className="border-b border-line-3 px-2 py-2.5 text-right">{int(ped)}</td>
                        <td className="border-b border-line-3 px-2 py-2.5 text-right whitespace-nowrap text-body">{brl(a)}</td>
                        <td className="border-b border-line-3 px-2 py-2.5 text-right whitespace-nowrap text-body">{brl(tot - a)}</td>
                        <td className="border-b border-line-3 px-2 py-2.5 text-right whitespace-nowrap font-bold">{brl(tot)}</td>
                        <td className="border-b border-line-3 px-2 py-2.5">
                          <div className="h-2 rounded-[4px] bg-bar-bg">
                            <div className="h-2 rounded-[4px] bg-wine" style={{ width: `${max > 0 ? ((tot / max) * 100).toFixed(1) : 0}%` }} />
                          </div>
                        </td>
                      </tr>
                    ))}
                    <tr>
                      <th scope="row" className="px-2 py-3 text-left font-bold">
                        Total
                      </th>
                      <td className="px-2 py-3 text-right font-bold">{int(p.pedidos)}</td>
                      <td className="px-2 py-3 text-right whitespace-nowrap font-bold">{brl(alm)}</td>
                      <td className="px-2 py-3 text-right whitespace-nowrap font-bold">{brl(p.fat - alm)}</td>
                      <td className="px-2 py-3 text-right whitespace-nowrap font-bold">{brl(p.fat)}</td>
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>
            </Card>
            <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-5">
              <Card as="section" aria-labelledby="rc-t" className="flex flex-col gap-2.5 p-5">
                <h2 id="rc-t" className="m-0 text-16 font-semibold">
                  Recebido por forma de pagamento
                </h2>
                {p.receb.length === 0 && <p className="m-0 text-14 text-meta">Nenhum pagamento no período.</p>}
                {p.receb.map(([nome, valor]) => (
                  <div key={nome} className="flex justify-between gap-2 text-14">
                    <span className="flex items-center gap-2 text-body">
                      {/* GRF-001: a mesma cor da forma de pagamento do Início. */}
                      <span aria-hidden className="size-2.5 flex-none rounded-[3px]" style={{ background: corDoMeio(nome) }} />
                      {nome}
                    </span>
                    <span>
                      <strong className="font-semibold">{brl(valor)}</strong> <span className="text-meta">{rt > 0 ? Math.round((valor / rt) * 100) : 0}%</span>
                    </span>
                  </div>
                ))}
              </Card>
            </div>
          </div>
        </>
      )}
    </Page>
  );
}

const th = 'border-b border-line-2 px-2 py-2.5 text-13 font-semibold text-meta';
const td = 'border-b border-line-3 px-2 py-2.5';

/** REL-005: caixa por turno, entregadores e serviço e gorjeta, no mesmo período. */
function Extras({ aba, x, periodo }: { aba: Exclude<Aba, 'vendas' | 'logs'>; x: RelatoriosExtras; periodo: PeriodoRel }) {
  // REL-007 (e): o caixa aberto, com cada lançamento e a impressão.
  const [caixaAberto, setCaixaAberto] = useState<string | null>(null);
  // REL-007 (f): tocar no entregador filtra as entregas dele.
  const [entregador, setEntregador] = useState('');
  if (aba === 'caixa') {
    return (
      <>
      <p className="m-0 text-14 text-support">Toque num caixa para ver o fechamento completo, com cada lançamento, e imprimir.</p>
      <Card className="px-4 py-1 md:hidden">
        {x.caixa.length === 0 && <p className="m-0 py-6 text-center text-meta">Nenhum turno no período.</p>}
        {x.caixa.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-label={`Abrir o caixa de ${t.operador}, ${t.quando}`}
            onClick={() => setCaixaAberto(t.id)}
            className="flex w-full flex-col gap-1 border-0 border-b border-line-3 bg-transparent py-3 text-left text-14 text-ink last:border-b-0"
          >
            <span className="flex items-baseline justify-between gap-2">
              <strong className="font-semibold">{t.quando}</strong>
              <span className={cx('font-semibold', t.diferenca ? 'text-bad-ink' : 'text-ok-ink')}>
                {t.diferenca === null ? (t.esperado === null ? 'Aberto' : '—') : t.diferenca === 0 ? 'Bateu' : `${brl(t.diferenca)}${t.reconhecido ? '' : ', sem ciência'}`}
              </span>
            </span>
            <span className="text-13 text-meta">{t.operador}</span>
            <span className="text-13 text-body tabular-nums">
              Vendas {brl(t.vendas)} · sangrias {brl(t.sangrias)} · despesas {brl(t.despesas)}
            </span>
            {t.esperado !== null && (
              <span className="text-13 text-body tabular-nums">
                Esperado {brl(t.esperado)} · contado {t.contado === null ? '—' : brl(t.contado)}
              </span>
            )}
          </button>
        ))}
      </Card>
      <Card className="overflow-x-auto px-4 py-2 max-md:hidden">
        <table className="w-full min-w-[820px] border-collapse text-14">
          <thead>
            <tr>
              {['Turno', 'Operador', 'Vendas em dinheiro', 'Sangrias', 'Despesas', 'Esperado', 'Contado', 'Diferença', ''].map((h, i) => (
                <th key={h} scope="col" className={cx(th, i > 1 ? 'text-right' : 'text-left')}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {x.caixa.length === 0 && (
              <tr>
                <td colSpan={9} className="py-6 text-center text-meta">
                  Nenhum turno no período.
                </td>
              </tr>
            )}
            {x.caixa.map((t) => (
              <tr key={t.id}>
                <td className={td}>{t.quando}</td>
                <td className={td}>{t.operador}</td>
                <td className={cx(td, 'whitespace-nowrap text-right')}>{brl(t.vendas)}</td>
                <td className={cx(td, 'whitespace-nowrap text-right')}>{brl(t.sangrias)}</td>
                <td className={cx(td, 'whitespace-nowrap text-right')}>{brl(t.despesas)}</td>
                <td className={cx(td, 'whitespace-nowrap text-right')}>{t.esperado === null ? 'Aberto' : brl(t.esperado)}</td>
                <td className={cx(td, 'whitespace-nowrap text-right')}>{t.contado === null ? '—' : brl(t.contado)}</td>
                <td className={cx(td, 'whitespace-nowrap text-right font-semibold', t.diferenca ? 'text-bad-ink' : '')} title={t.justificativa ?? undefined}>
                  {t.diferenca === null ? '—' : t.diferenca === 0 ? 'Bateu' : `${brl(t.diferenca)}${t.reconhecido ? '' : ', sem ciência'}`}
                </td>
                <td className={cx(td, 'text-right')}>
                  <Button size="sm" onClick={() => setCaixaAberto(t.id)} aria-label={`Abrir o caixa de ${t.operador}, ${t.quando}`}>
                    Abrir
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {caixaAberto && <CaixaAberto id={caixaAberto} onClose={() => setCaixaAberto(null)} />}
      </>
    );
  }
  if (aba === 'entregadores') {
    const nomeDoEntregador = (nome: string) => (
      <button type="button" onClick={() => setEntregador(entregador === nome ? '' : nome)} aria-pressed={entregador === nome} className="tap border-0 bg-transparent p-0 text-left font-semibold text-wine underline-offset-2 hover:underline">
        {nome}
      </button>
    );
    return (
      <>
      <Card className="overflow-x-auto px-4 py-2">
        <ul className="m-0 list-none p-0 md:hidden">
          {x.entregadores.map((e) => (
            <li key={e.nome} className="flex flex-col gap-1 border-b border-line-3 py-3 text-14">
              <span className="flex items-baseline justify-between gap-2">
                <strong className="font-semibold">{nomeDoEntregador(e.nome)}</strong>
                <span className="text-13 text-meta">{int(e.entregas)} entregas</span>
              </span>
              <span className="text-13 text-body tabular-nums">
                Remuneração {brl(e.remuneracao)} · pago {brl(e.pago)}
              </span>
              {e.deve > 0 && <span className="text-13 font-semibold text-warn-ink">Deve {brl(e.deve)} ao restaurante</span>}
            </li>
          ))}
        </ul>
        <table className="w-full min-w-[640px] border-collapse text-14 max-md:hidden">
          <thead>
            <tr>
              {['Entregador', 'Entregas', 'Remuneração', 'Pago', 'Deve ao restaurante hoje'].map((h, i) => (
                <th key={h} scope="col" className={cx(th, i > 0 ? 'text-right' : 'text-left')}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {x.entregadores.map((e) => (
              <tr key={e.nome}>
                <td className={cx(td, 'font-semibold')}>{nomeDoEntregador(e.nome)}</td>
                <td className={cx(td, 'whitespace-nowrap text-right')}>{int(e.entregas)}</td>
                <td className={cx(td, 'whitespace-nowrap text-right')}>{brl(e.remuneracao)}</td>
                <td className={cx(td, 'whitespace-nowrap text-right')}>{brl(e.pago)}</td>
                <td className={cx(td, 'whitespace-nowrap text-right font-semibold', e.deve > 0 && 'text-warn-ink')}>{e.deve ? brl(e.deve) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="m-0 px-2 py-3 text-13 text-support">
          A remuneração é a taxa calculada de cada entrega mais os ajustes; é paga à parte do que o entregador devolve. Toque no nome para ver só as entregas dele.
        </p>
      </Card>
      <EntregasDoPeriodo periodo={periodo} entregador={entregador} onEntregador={setEntregador} />
      </>
    );
  }
  return (
    <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))' }}>
      {(['servico', 'gorjeta'] as const).map((c) => {
        const d = x.servico[c];
        return (
          <Card key={c} as="section" className="flex flex-col gap-2 p-5">
            <h2 className="m-0 text-16 font-semibold">{c === 'servico' ? 'Taxa de serviço' : 'Gorjeta'}</h2>
            <div className="flex justify-between text-14">
              <span className="text-body">Recebido no período</span>
              <strong className="font-semibold">{brl(d.recebido)}</strong>
            </div>
            <div className="flex justify-between text-14">
              <span className="text-body">Repassado no período</span>
              <strong className="font-semibold">{brl(d.repassado)}</strong>
            </div>
            <div className="flex justify-between border-t border-line-2 pt-2 text-14">
              <span className="font-semibold">Disponível hoje para repassar</span>
              <strong className={cx('font-bold', d.disponivel < 0 && 'text-bad-ink')}>{brl(d.disponivel)}</strong>
            </div>
            {d.porPessoa.map((p) => (
              <div key={p.nome} className="flex justify-between text-13 text-support">
                <span>{p.nome}</span>
                <span>{brl(p.valor)}</span>
              </div>
            ))}
          </Card>
        );
      })}
    </div>
  );
}
