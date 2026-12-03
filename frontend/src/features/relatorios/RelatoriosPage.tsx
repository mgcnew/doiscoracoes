import { useCallback, useState } from 'react';
import { Button, Card, ErrorState, LoadingRows, Segmented } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { toCsv, totalAlmoco, variacao, variacaoTexto, type RelatoriosExtras, type ReportKey, type ReportPeriod } from '@/domain/relatorios';
import { brl, int } from '@/lib/format';
import { downloadText } from '@/lib/download';
import { cx } from '@/lib/cx';

/** Relatórios (artboard desktop 1440). "Baixar planilha" gera CSV dos dados simulados. */
export function RelatoriosPage() {
  const load = useCallback(() => services.relatorios.getRelatorios(), []);
  const res = useResource(load);
  const [key, setKey] = useState<ReportKey>('semana');

  if (res.status === 'loading')
    return (
      <Page>
        <Card className="p-5">
          <LoadingRows label="Carregando relatórios" />
        </Card>
      </Page>
    );
  if (res.status === 'error')
    return (
      <Page>
        <ErrorState title="Os relatórios não carregaram" onRetry={res.reload} />
      </Page>
    );
  return <Relatorio reports={res.data} periodo={key} onPeriodo={setKey} />;
}

type Aba = 'vendas' | 'caixa' | 'entregadores' | 'servico';
const ABAS: Array<{ value: Aba; label: string }> = [
  { value: 'vendas', label: 'Vendas' },
  { value: 'caixa', label: 'Caixa' },
  { value: 'entregadores', label: 'Entregadores' },
  { value: 'servico', label: 'Serviço e gorjeta' },
];

function Relatorio({ reports, periodo: key, onPeriodo: setKey }: { reports: Record<ReportKey, ReportPeriod>; periodo: ReportKey; onPeriodo: (k: ReportKey) => void }) {
  const p = reports[key];
  const [aba, setAba] = useState<Aba>('vendas');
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
            <Segmented
              label="Período"
              value={key}
              onChange={setKey}
              options={(Object.keys(reports) as ReportKey[]).map((k) => ({ value: k, label: reports[k].label }))}
            />
            <Button icon="baixar" onClick={() => window.print()}>
              Baixar PDF
            </Button>
            <Button onClick={() => downloadText(`relatorio-${key}.csv`, toCsv(p))}>Baixar planilha</Button>
          </div>
        }
      />
      {p.extras && (
        <div className="print:hidden">
          <Segmented label="Relatório" value={aba} onChange={setAba} options={ABAS} />
        </div>
      )}
      {aba !== 'vendas' && p.extras ? (
        <Extras aba={aba} x={p.extras} />
      ) : (
        <>
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))' }}>
            {cards.map((c) => (
              <Card key={c.label} className="flex flex-col gap-1 px-[18px] py-4">
                <span className="text-14 font-semibold text-body">{c.label}</span>
                <strong className="font-display text-30 leading-[1.1] font-semibold">{c.value}</strong>
                <span className="text-13 text-support">{c.help}</span>
              </Card>
            ))}
            <div className="flex flex-col gap-1 rounded-16 border-[1.5px] border-dashed border-est-line bg-est-bg px-[18px] py-4">
              <span className="text-14 font-semibold text-body">Resultado gerencial</span>
              <strong className="font-display text-30 leading-[1.1] font-semibold">{brl(p.fat - p.desp)}</strong>
              <span className="text-13 text-support">Faturamento menos despesas registradas. Não é lucro nem saldo.</span>
            </div>
          </div>
          <div className="flex flex-wrap items-start gap-5">
            <Card as="section" aria-labelledby="tb-t" className="flex min-w-0 flex-[2_1_560px] flex-col gap-2 px-4 py-[18px] md:px-5">
              <h2 id="tb-t" className="m-0 text-16 font-semibold">
                {p.tableTitle}
              </h2>
              <div className="overflow-x-auto">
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
                        <td className="border-b border-line-3 px-2 py-2.5 text-right text-body">{brl(a)}</td>
                        <td className="border-b border-line-3 px-2 py-2.5 text-right text-body">{brl(tot - a)}</td>
                        <td className="border-b border-line-3 px-2 py-2.5 text-right font-bold">{brl(tot)}</td>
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
                      <td className="px-2 py-3 text-right font-bold">{brl(alm)}</td>
                      <td className="px-2 py-3 text-right font-bold">{brl(p.fat - alm)}</td>
                      <td className="px-2 py-3 text-right font-bold">{brl(p.fat)}</td>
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
                    <span className="text-body">{nome}</span>
                    <span>
                      <strong className="font-semibold">{brl(valor)}</strong> <span className="text-meta">{rt > 0 ? Math.round((valor / rt) * 100) : 0}%</span>
                    </span>
                  </div>
                ))}
              </Card>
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
function Extras({ aba, x }: { aba: Exclude<Aba, 'vendas'>; x: RelatoriosExtras }) {
  if (aba === 'caixa') {
    return (
      <Card className="overflow-x-auto px-4 py-2">
        <table className="w-full min-w-[820px] border-collapse text-14">
          <thead>
            <tr>
              {['Turno', 'Operador', 'Vendas em dinheiro', 'Sangrias', 'Despesas', 'Esperado', 'Contado', 'Diferença'].map((h, i) => (
                <th key={h} scope="col" className={cx(th, i > 1 ? 'text-right' : 'text-left')}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {x.caixa.length === 0 && (
              <tr>
                <td colSpan={8} className="py-6 text-center text-meta">
                  Nenhum turno no período.
                </td>
              </tr>
            )}
            {x.caixa.map((t, i) => (
              <tr key={i}>
                <td className={td}>{t.quando}</td>
                <td className={td}>{t.operador}</td>
                <td className={cx(td, 'text-right')}>{brl(t.vendas)}</td>
                <td className={cx(td, 'text-right')}>{brl(t.sangrias)}</td>
                <td className={cx(td, 'text-right')}>{brl(t.despesas)}</td>
                <td className={cx(td, 'text-right')}>{t.esperado === null ? 'Aberto' : brl(t.esperado)}</td>
                <td className={cx(td, 'text-right')}>{t.contado === null ? '—' : brl(t.contado)}</td>
                <td className={cx(td, 'text-right font-semibold', t.diferenca ? 'text-bad-ink' : '')} title={t.justificativa ?? undefined}>
                  {t.diferenca === null ? '—' : t.diferenca === 0 ? 'Bateu' : `${brl(t.diferenca)}${t.reconhecido ? '' : ', sem ciência'}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    );
  }
  if (aba === 'entregadores') {
    return (
      <Card className="overflow-x-auto px-4 py-2">
        <table className="w-full min-w-[640px] border-collapse text-14">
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
                <td className={cx(td, 'font-semibold')}>{e.nome}</td>
                <td className={cx(td, 'text-right')}>{int(e.entregas)}</td>
                <td className={cx(td, 'text-right')}>{brl(e.remuneracao)}</td>
                <td className={cx(td, 'text-right')}>{brl(e.pago)}</td>
                <td className={cx(td, 'text-right font-semibold', e.deve > 0 && 'text-warn-ink')}>{e.deve ? brl(e.deve) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="m-0 px-2 py-3 text-13 text-support">
          A remuneração é a taxa calculada de cada entrega mais os ajustes; é paga à parte do que o entregador devolve.
        </p>
      </Card>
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
