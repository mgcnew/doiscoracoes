import { useCallback, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
  Button,
  ButtonLink,
  Card,
  SelectField,
  EstimateCard,
  ErrorState,
  Icon,
  IconButton,
  Modal,
  MoneyBand,
  MoneyField,
  Segmented,
  StatusPill,
  Dot,
  Tag,
  DateField,
  ToneIcon,
  useToast,
} from '@/components/ui';
import { Logo } from '@/components/layout/Logo';
import { Page, PageHeader } from '@/components/layout/Page';
import { useUser } from '@/app/session';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import {
  corDoMeio,
  faltaCobrir,
  melhorBarra,
  participacao,
  recebimentosComPercentual,
  resultadoGerencial,
  ticketMedio,
  totalContas,
  totalGrupo,
  type PainelData,
  PERIOD_LABEL,
  type PeriodKey,
  type SalesPeriod,
  avisoEscondido,
} from '@/domain/painel';
import { brl, int, parseBRL } from '@/lib/format';
import { cx } from '@/lib/cx';
import { copyText } from '@/lib/clipboard';
import { isValidDate } from '@/lib/date';
import { SalesChart } from './SalesChart';
import { Contagem } from './Contagem';
import { useOutletContext } from 'react-router';
import { EsqueletoPagina } from '@/components/ui/Esqueleto';

const PERIOD_ORDER: PeriodKey[] = ['hoje', 'ontem', 'semana', 'mes'];

/**
 * Painel dos proprietários. Uma única rota responsiva:
 * - < 768 px: composição do artboard "mobile 390";
 * - ≥ 768 px: composição do artboard "desktop 1440" (o tablet 768 usa a mesma,
 *   empilhando os blocos e mostrando a logo no topo).
 */
export function PainelPage() {
  const load = useCallback(() => services.painel.getPainel(), []);
  const res = useResource(load);
  const [period, setPeriod] = useState<Periodo>('hoje');
  // "Outras datas": o período escolhido, carregado à parte do resto do painel.
  const [outro, setOutro] = useState<SalesPeriod | null>(null);
  const [datasOpen, setDatasOpen] = useState(false);
  const [saldoOpen, setSaldoOpen] = useState(false);
  // Ontem, semana e mês: buscados quando a pessoa clica, e guardados enquanto a tela está aberta.
  const [extras, setExtras] = useState<Partial<Record<PeriodKey, SalesPeriod>>>({});
  const [buscando, setBuscando] = useState<PeriodKey | null>(null);
  const toast = useToast();
  const user = useUser();

  if (res.status === 'loading') {
    return <EsqueletoPagina formato="cartoes" titulo="Início" />;
  }
  if (res.status === 'error') {
    return (
      <Page>
        <ErrorState title="O painel não carregou" onRetry={res.reload}>
          Verifique a conexão e tente de novo.
        </ErrorState>
      </Page>
    );
  }

  const data = res.data;
  const prontos = { ...extras, ...data.periods };
  const hoje = prontos.hoje;
  if (!hoje) return null;
  const p = period === 'outro' ? (outro ?? hoje) : (prontos[period] ?? hoje);
  const escolher = async (k: Periodo) => {
    if (k === 'outro' || prontos[k]) return setPeriod(k);
    setBuscando(k);
    try {
      const sp = await services.painel.getPeriodoPronto(k);
      setExtras((e) => ({ ...e, [k]: sp }));
      setPeriod(k);
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível carregar o período.' });
    } finally {
      setBuscando(null);
    }
  };
  const periodProps = { data, p, period: buscando ?? period, setPeriod: (k: Periodo) => void escolher(k), onOutrasDatas: () => setDatasOpen(true), buscando: !!buscando };

  return (
    <Page>
      <Logo width={150} className="hidden md:block xl:hidden" />
      <HeaderBlock data={data} name={user.name} />
      <div className="md:hidden">
        <MobilePainel {...periodProps} />
      </div>
      <div className="hidden flex-col gap-6 md:flex xl:gap-7">
        <DesktopPainel {...periodProps} onSaldo={() => setSaldoOpen(true)} />
      </div>
      <DatasDialog
        open={datasOpen}
        onClose={() => setDatasOpen(false)}
        onCarregado={(sp) => {
          setOutro(sp);
          setPeriod('outro');
          setDatasOpen(false);
        }}
      />
      <SaldoDialog
        open={saldoOpen}
        onClose={() => setSaldoOpen(false)}
        atual={data.projecao.saldoInformado}
        onSaved={() => {
          setSaldoOpen(false);
          res.reload();
        }}
      />
    </Page>
  );
}

/** UX-17: avisos (conta vencida, estoque baixo, nota para conferir...) no topo do Início. */
function AvisosNoTopo({ alerts }: { alerts: PainelData['alerts'] }) {
  if (!alerts.length) return null;
  return (
    <section aria-label="Precisa de atenção" className="grid gap-2.5 [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]">
      {alerts.map((al) => (
        <Link
          key={al.title}
          to={al.to}
          className="flex items-start gap-3 rounded-14 border border-line bg-surface p-3.5 text-ink no-underline hover:bg-hover hover:text-ink"
        >
          <ToneIcon tone={al.tone} icon={al.icon} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-14 font-semibold">{al.title}</span>
            <span className="text-13 text-support">{al.text}</span>
            <span className="mt-0.5 text-13 font-semibold text-wine">{al.action}</span>
          </span>
        </Link>
      ))}
    </section>
  );
}

function HeaderBlock({ data, name }: { data: PainelData; name: string }) {
  const { openAlerts } = useOutletContext<{ openAlerts: () => void }>();
  return (
    <PageHeader
      size="lg"
      eyebrow={data.dataHora}
      title={`${data.saudacao}, ${name}`}
      actions={
        <div className="hidden flex-wrap gap-2.5 md:flex">
          {/* AVI-002: o número conta só os que a pessoa não limpou nem adiou. */}
          <IconButton icon="sino" label={`Avisos (${data.alerts.filter((a) => !avisoEscondido(a, data.ocultos)).length})`} dot={data.alerts.some((a) => !avisoEscondido(a, data.ocultos))} onClick={openAlerts} />
          <ButtonLink to="/caixa" variant="quiet" icon="caixa">
            Caixa do turno
          </ButtonLink>
          <ButtonLink to="/pedidos/novo" variant="primary" icon="novo">
            Novo pedido
          </ButtonLink>
        </div>
      }
    />
  );
}

type Periodo = PeriodKey | 'outro';

interface PeriodProps {
  data: PainelData;
  p: SalesPeriod;
  period: Periodo;
  setPeriod: (k: Periodo) => void;
  /** Abre a escolha de "Outras datas". */
  onOutrasDatas: () => void;
  /** Buscando as vendas do período escolhido: o bloco de vendas fica esmaecido. */
  buscando?: boolean;
}

function useBills(data: PainelData) {
  const total = totalContas(data.bills.groups);
  return { total };
}

/* ---------------------------------- Desktop / tablet ---------------------------------- */

function DesktopPainel({ data, p, period, setPeriod, onOutrasDatas, buscando, onSaldo }: PeriodProps & { onSaldo: () => void }) {
  const toast = useToast();
  // UX-19: copia de verdade e avisa, como no Financeiro.
  const copiarBoleto = async (linha?: string) => {
    if (!linha) return toast.show({ message: 'Esta conta não tem a linha digitável cadastrada. Abra no Financeiro.', actionLabel: 'Ok' });
    const ok = await copyText(linha);
    toast.show({ message: ok ? 'Código do boleto copiado. Cole no aplicativo do banco.' : 'O navegador não permitiu copiar.', actionLabel: 'Ok' });
  };
  // REL-004: sem "Ver financeiro e relatórios", só o operacional.
  const fin = data.financeiroVisivel !== false;
  const receb = recebimentosComPercentual(p.recebimentos);
  const { total: totalBills } = useBills(data);
  const a = data.agora;

  return (
    <>
      {/* Situação agora */}
      <section aria-label="Situação agora" className="flex flex-wrap overflow-hidden rounded-14 border border-line bg-surface">
        <NowItem className="basis-[220px]" icon={<span aria-hidden className="size-2.5 flex-none rounded-full bg-ok shadow-[0_0_0_4px_var(--color-ok-ring)]" />} title={a.pizzariaAberta.titulo} detail={a.pizzariaAberta.detalhe} />
        <NowItem className="basis-[220px]" icon={<Icon name="caixa" size={20} className="text-meta" />} title={a.caixa.titulo} detail={a.caixa.detalhe} />
        <NowItem className="basis-[180px]" icon={<Icon name="pedidos" size={20} className="text-meta" />} title={a.pedidos.titulo} detail={a.pedidos.detalhe} />
        <NowItem className="basis-[180px]" icon={<Icon name="entregas" size={20} className="text-meta" />} title={a.entregas.titulo} detail={a.entregas.detalhe} last />
      </section>

      {/* UX-17: o que precisa de atenção logo no começo, antes das vendas. */}
      <AvisosNoTopo alerts={data.alerts} />

      {/* Vendas */}
      {fin && (
      <section aria-labelledby="h-vendas" aria-busy={buscando} className={cx('flex flex-col gap-4 transition-opacity', buscando && 'opacity-60')}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 id="h-vendas" className="m-0 font-display text-22 font-semibold">
              Vendas
            </h2>
            <p className="m-0 text-14 text-support">{p.subtitle}. Valores vendidos; não é lucro nem saldo em conta.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Segmented
              label="Período"
              value={period}
              onChange={setPeriod}
              options={PERIOD_ORDER.map((k) => ({ value: k, label: PERIOD_LABEL[k] }))}
            />
            <Button
              size="sm"
              variant={period === 'outro' ? 'secondary' : 'quiet'}
              icon="calendario"
              iconSize={17}
              aria-pressed={period === 'outro'}
              className={cx('font-medium', period === 'outro' && 'border-wine text-wine')}
              onClick={onOutrasDatas}
            >
              {period === 'outro' ? rotuloDatas(p) : 'Outras datas'}
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-stretch gap-5">
          <Card as="article" className="flex flex-[2_1_560px] flex-col gap-[22px] px-[26px] py-6">
            <div className="flex flex-wrap items-end justify-between gap-5">
              <div className="flex flex-col gap-1.5">
                <span className="text-14 font-semibold text-support">Faturamento</span>
                <span className="font-display text-46 leading-none font-semibold tracking-[-0.02em]">
                  <Contagem valor={p.faturamento} chave={chaveDoPeriodo(p)} formato={brl} />
                </span>
                <span className="flex items-center gap-1.5 text-14 text-ok-ink">
                  <Icon name="setaCima" size={16} />
                  <strong className="font-semibold">{p.comparacao}</strong>
                  <span className="text-support">{p.comparacaoTexto}</span>
                </span>
              </div>
              <div className="flex gap-7">
                <Metric label="Pedidos" value={<Contagem valor={p.pedidos} chave={chaveDoPeriodo(p)} formato={(v) => int(Math.round(v))} />} />
                <Metric label="Ticket médio" value={<Contagem valor={ticketMedio(p)} chave={chaveDoPeriodo(p)} formato={brl} />} />
              </div>
            </div>

            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))' }}>
              {p.turnos.map((t) => (
                <div key={t.nome} className="flex items-center justify-between gap-3 rounded-12 border border-line-2 bg-subtle px-4 py-3.5">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-semibold">
                      {t.nome} <span className="font-normal text-meta">{t.sub}</span>
                    </span>
                    <span className="flex items-center gap-1.5 text-13 text-meta">
                      {t.live && <span aria-hidden className="size-2 rounded-full bg-gold" />}
                      {t.status ?? `${participacao(t.valor, p.faturamento)}% do faturamento`}
                    </span>
                  </div>
                  <div className="flex flex-col items-end gap-0.5">
                    <span className="text-18 font-semibold">{brl(t.valor)}</span>
                    <span className="text-13 text-meta">{int(t.pedidos)} pedidos</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="m-0 text-15 font-semibold">{p.chartTitle}</h3>
                {p.chartNote && (
                  <span className="flex items-center gap-2 text-13 text-meta">
                    <span aria-hidden className="h-2.5 w-3.5 rounded-[3px] border-[1.5px] border-dashed border-dash" />
                    {p.chartNote}
                  </span>
                )}
              </div>
              <div className="overflow-x-auto">
                <div className="min-w-[560px]">
                  <SalesChart key={chaveDoPeriodo(p)} period={p} />
                </div>
              </div>
            </div>
          </Card>

          <Card as="article" className="flex flex-[1_1_300px] flex-col gap-[18px] p-6">
            <div className="flex flex-col gap-1">
              <h3 className="m-0 text-16 font-semibold">Recebido por forma de pagamento</h3>
              <p className="m-0 text-14 text-support">
                Já entrou: <strong className="font-semibold text-ink">{brl(receb.total)}</strong>
              </p>
            </div>
            <ReceivedBars key={chaveDoPeriodo(p)} rows={receb.rows} />
            {p.emAberto > 0 && (
              <div className="flex justify-between gap-2 rounded-10 bg-[#F7F4F3] px-3 py-2.5 text-14">
                <span className="text-body">Em aberto, pedidos ainda não pagos</span>
                <strong className="font-semibold whitespace-nowrap">{brl(p.emAberto)}</strong>
              </div>
            )}
            <div className="flex flex-col gap-2.5 border-t border-line-2 pt-4">
              <h3 className="m-0 text-14 font-semibold text-body">Pedidos por canal</h3>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['Mesa', p.canais.mesa],
                    ['Balcão', p.canais.balcao],
                    ['Delivery', p.canais.delivery],
                  ] as const
                ).map(([label, v]) => (
                  <div key={label} className="flex flex-col gap-0.5 rounded-10 border border-line-2 px-3 py-2.5">
                    <span className="text-13 text-meta">{label}</span>
                    <span className="text-20 font-semibold">
                      <Contagem valor={v} chave={chaveDoPeriodo(p)} formato={(x) => int(Math.round(x))} />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>
      </section>
      )}

      {/* Agora */}
      <section aria-labelledby="h-agora" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 id="h-agora" className="m-0 font-display text-22 font-semibold">
              Agora
            </h2>
            <p className="m-0 text-14 text-support">Pedidos e avisos em tempo real, atualizado às {a.atualizadoAs}</p>
          </div>
          <Link to="/pedidos" className="tap text-14 font-semibold no-underline">
            Ver todos os pedidos
          </Link>
        </div>
        <div className="flex flex-wrap items-stretch gap-5">
          <Card as="article" className="flex flex-[2_1_560px] flex-col gap-4 px-5 pt-5 pb-4">
            <h3 className="m-0 px-1 text-16 font-semibold">Pedidos em andamento</h3>
            <div className="grid gap-2.5" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(130px, 100%), 1fr))' }}>
              {data.pipeline.map((s) => (
                <Link
                  key={s.label}
                  to="/pedidos"
                  className={cx(
                    'flex flex-col gap-1 rounded-12 border px-3.5 py-3 no-underline',
                    s.tone === 'warning' ? 'border-warn-line bg-warn-surface' : 'border-line-2 bg-surface hover:bg-subtle',
                  )}
                >
                  <span className="flex items-center gap-1.5 text-13 text-body">
                    <Dot tone={s.tone} />
                    {s.label}
                  </span>
                  <span className="text-26 font-semibold text-ink">{s.count}</span>
                </Link>
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[660px] border-collapse text-14">
                <thead>
                  <tr>
                    {['Pedido', 'Onde', 'Itens', 'Valor', 'Situação'].map((h) => (
                      <th
                        key={h}
                        scope="col"
                        className={cx('border-b border-line-2 px-2.5 py-2 text-13 font-semibold text-meta', h === 'Valor' ? 'text-right' : 'text-left')}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.orders.map((o) => (
                    <tr key={o.id} className="hover:bg-[#FBF9F8]">
                      <td className="border-b border-line-3 px-2.5 py-3 whitespace-nowrap">
                        <Link to={`/pedidos?pedido=${o.id}`} className="font-semibold text-ink no-underline hover:text-wine">
                          {o.numero}
                        </Link>
                      </td>
                      <td className="border-b border-line-3 px-2.5 py-3">
                        <span className="flex flex-col">
                          <span className="font-medium">{o.tipo}</span>
                          <span className="text-13 text-meta">{o.quem}</span>
                        </span>
                      </td>
                      <td className="max-w-[260px] border-b border-line-3 px-2.5 py-3 text-body">{o.itens}</td>
                      <td className="border-b border-line-3 px-2.5 py-3 text-right font-semibold whitespace-nowrap">{brl(o.valor)}</td>
                      <td className="border-b border-line-3 px-2.5 py-3">
                        <span className="flex flex-col items-start gap-[3px]">
                          <StatusPill tone={o.tone}>{o.situacao}</StatusPill>
                          <span className="text-13 text-meta">{o.tempo}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-12 bg-subtle px-3.5 py-3">
              <span className="text-14 text-body">
                Taxas de entrega a acertar hoje: <strong className="font-semibold text-ink">{brl(a.taxasAcertar.total)}</strong> {a.taxasAcertar.detalhe}
              </span>
              <Link to="/entregas" className="tap text-14 font-semibold no-underline">
                Entregas e acertos
              </Link>
            </div>
          </Card>

        </div>
      </section>

      {/* Financeiro */}
      {fin && (
      <MoneyBand aria-labelledby="h-fin" className="flex flex-col gap-4 p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 id="h-fin" className="m-0 font-display text-22 font-semibold">
              Financeiro
            </h2>
            <p className="m-0 text-14 text-body">Compromissos e resultado registrados no sistema. Para saldo real, confira o extrato do banco.</p>
          </div>
          <Link to="/financeiro" className="tap text-14 font-semibold no-underline">
            Abrir financeiro
          </Link>
        </div>
        <div className="flex flex-wrap items-stretch gap-5">
          <article className="flex min-w-0 flex-[2_1_540px] flex-col gap-4 rounded-16 bg-surface px-6 py-[22px]">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="m-0 text-16 font-semibold">Contas a pagar até {data.bills.ate}</h3>
              <span className="text-14 text-support">
                Total <strong className="text-18 font-semibold text-ink">{brl(totalBills)}</strong>
              </span>
            </div>
            {data.bills.groups.map((g) => (
              <div key={g.title} className="flex flex-col">
                <div className="flex items-center justify-between gap-2 border-b border-line-2 pt-1.5 pb-2">
                  <span className="flex flex-wrap items-center gap-2">
                    {g.late && (
                      <Tag tone="danger" icon="alerta">
                        Vencida
                      </Tag>
                    )}
                    <strong className="text-14 font-semibold">{g.title}</strong>
                    <span className="text-13 text-meta">
                      {g.rows.length} {g.rows.length === 1 ? 'conta' : 'contas'}
                    </span>
                  </span>
                  <span className="text-14 font-semibold">{brl(totalGrupo(g))}</span>
                </div>
                {g.rows.map((r) => (
                  <div key={r.fornecedor} className="flex items-center gap-3 border-b border-[#F5F1EF] py-2.5 hover:bg-[#FBF9F8]">
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="text-14 font-medium">{r.fornecedor}</span>
                      <span className="text-13 text-meta">{r.descricao}</span>
                    </div>
                    <span className="text-14 font-semibold whitespace-nowrap">{brl(r.valor)}</span>
                    {r.boleto ? (
                      <IconButton
                        icon="copiar"
                        iconSize={16}
                        size={36}
                        className="rounded-10 text-body"
                        label="Copiar linha digitável do boleto"
                        onClick={() => void copiarBoleto(r.linhaDigitavel)}
                      />
                    ) : (
                      <span aria-hidden className="w-9 flex-none" />
                    )}
                  </div>
                ))}
              </div>
            ))}
          </article>

          <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-5">
            <ProjectionCard data={data} onSaldo={onSaldo} />
            <ResultCard p={p} />
          </div>
        </div>
      </MoneyBand>
      )}
    </>
  );
}

function NowItem({ icon, title, detail, last, className }: { icon: ReactNode; title: string; detail: string; last?: boolean; className?: string }) {
  return (
    <div className={cx('flex flex-1 items-center gap-3 px-[18px] py-3.5', !last && 'border-r border-line-2', className)}>
      {icon}
      <span className="flex flex-col">
        <strong className="text-14 font-semibold">{title}</strong>
        <span className="text-13 text-meta">{detail}</span>
      </span>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-13 text-meta">{label}</span>
      <span className="text-22 font-semibold">{value}</span>
    </div>
  );
}

/** GRF-001: o período mostrado; trocar de período repete a animação dos gráficos e números. */
const chaveDoPeriodo = (p: SalesPeriod) => `${p.key}|${p.subtitle}`;

function ReceivedBars({ rows }: { rows: Array<{ forma: string; valor: number; pct: number }> }) {
  return (
    <div className="flex flex-col gap-3.5">
      {rows.map((r, i) => (
        <div key={r.forma} className="flex flex-col gap-1.5">
          <div className="flex justify-between gap-2 text-14">
            <span className="flex items-center gap-2">
              <span aria-hidden className="size-2.5 flex-none rounded-[3px]" style={{ background: corDoMeio(r.forma) }} />
              {r.forma}
            </span>
            <span>
              <strong className="font-semibold">{brl(r.valor)}</strong> <span className="text-meta">{r.pct}%</span>
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-[3px] bg-bar-bg">
            {/* GRF-001: a cor da forma de pagamento; cresce da esquerda, uma após a outra. */}
            <div className="animate-dc-barra-x h-1.5 rounded-[3px]" style={{ width: `${r.pct}%`, background: corDoMeio(r.forma), '--atraso': `${150 + i * 90}ms` } as CSSProperties} />
          </div>
        </div>
      ))}
    </div>
  );
}

function ProjectionCard({ data, onSaldo, compact }: { data: PainelData; onSaldo?: () => void; compact?: boolean }) {
  const pr = data.projecao;
  return (
    <EstimateCard className={cx('flex flex-col', compact ? 'gap-2.5 p-4' : 'gap-3 p-5')}>
      <div className="flex items-center gap-2 text-info-ink">
        <Icon name="info" size={18} />
        <h3 className="m-0 text-15 font-semibold">{pr.titulo}</h3>
      </div>
      <div className={cx('flex flex-col text-14', compact ? 'gap-1.5' : 'gap-2')}>
        <div className="flex justify-between gap-2">
          <span className="text-body">Contas a pagar</span>
          <strong className="font-semibold">{brl(pr.contasAPagar)}</strong>
        </div>
        {pr.saldoCalculado !== undefined && (
          <div className="flex justify-between gap-2">
            <span className="flex flex-col text-body">
              Saldo calculado
              <span className="text-12 text-meta">todas as contas, pelo que o sistema registrou</span>
            </span>
            <strong className="font-semibold">{brl(pr.saldoCalculado)}</strong>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <span className="flex flex-col text-body">
            {pr.saldoCalculado !== undefined ? 'Saldo informado, do extrato' : compact ? 'Saldo informado' : 'Saldo informado, conta principal'}
            <span className="text-12 text-meta">
              {pr.saldoInformadoEm === 'nunca' ? 'ainda não informado' : compact ? `conta principal, em ${pr.saldoInformadoEm}` : `informado por ${pr.saldoInformadoPor} em ${pr.saldoInformadoEm}`}
            </span>
          </span>
          <strong className="font-semibold">{brl(pr.saldoInformado)}</strong>
        </div>
        <div className={cx('flex justify-between gap-2 border-t border-dashed border-est-line-2', compact ? 'pt-1.5' : 'pt-2')}>
          <span className="font-semibold">Falta cobrir</span>
          <strong className="font-bold text-warn-ink">{brl(faltaCobrir(pr))}</strong>
        </div>
      </div>
      <p className="m-0 text-13 text-body">
        {pr.saldoCalculado !== undefined
          ? 'Estimativa com base no saldo calculado. Compare com o extrato antes de decidir.'
          : compact
            ? 'Estimativa com base no saldo informado. Não é o saldo do banco.'
            : 'Estimativa gerencial com base no saldo informado. Não é o saldo do banco.'}
      </p>
      {onSaldo && (
        <button
          type="button"
          onClick={onSaldo}
          className="h-10 self-start rounded-10 border border-est-line-2 bg-surface px-3.5 text-14 font-semibold text-info-ink hover:bg-info-bg"
        >
          Atualizar saldo informado
        </button>
      )}
    </EstimateCard>
  );
}

function ResultCard({ p, compact }: { p: SalesPeriod; compact?: boolean }) {
  return (
    <article className={cx('flex flex-col rounded-16 bg-surface', compact ? 'gap-2 p-4' : 'gap-2.5 p-5')}>
      <div className="flex flex-col gap-0.5">
        <h3 className="m-0 text-15 font-semibold">Resultado gerencial</h3>
        <span className="text-13 text-meta">{p.subtitle}</span>
      </div>
      <div className={cx('flex flex-col text-14', compact ? 'gap-2' : 'gap-2')}>
        <div className="flex justify-between gap-2">
          <span className="text-body">Faturamento</span>
          <span className="font-semibold">{brl(p.faturamento)}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-body">Despesas registradas</span>
          <span className="font-semibold">− {brl(p.despesas)}</span>
        </div>
        <div className="flex justify-between gap-2 border-t border-line-2 pt-2">
          <span className="font-semibold">Resultado</span>
          <span className={cx('font-bold', compact ? 'text-17' : 'text-18')}>{brl(resultadoGerencial(p))}</span>
        </div>
      </div>
      <p className="m-0 text-13 text-support">
        {compact ? 'Só despesas lançadas no sistema. Não é lucro contábil.' : 'Considera só as despesas lançadas no sistema. Não é lucro contábil.'}
      </p>
    </article>
  );
}

/* ---------------------------------- Celular ---------------------------------- */

function MobilePainel({ data, p, period, setPeriod, onOutrasDatas, buscando }: PeriodProps) {
  const fin = data.financeiroVisivel !== false;
  const receb = recebimentosComPercentual(p.recebimentos);
  const best = melhorBarra(p.bars);
  const bestLabel = { hora: 'Melhor hora: ', dia: 'Melhor dia: ', semana: 'Melhor semana: ' }[p.unit];
  const { total: totalBills } = useBills(data);
  const a = data.agora;

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Situação agora" className="grid grid-cols-2 rounded-14 border border-line bg-surface">
        <div className="flex gap-2.5 border-r border-line-2 px-3.5 py-3">
          <span aria-hidden className="mt-1.5 size-[9px] flex-none rounded-full bg-ok shadow-[0_0_0_4px_var(--color-ok-ring)]" />
          <span className="flex flex-col">
            <strong className="text-14 font-semibold">{a.pizzariaAberta.titulo}</strong>
            <span className="text-13 text-meta">{a.pizzariaAberta.detalheCurto}</span>
          </span>
        </div>
        <div className="flex gap-2.5 px-3.5 py-3">
          <Icon name="caixa" size={18} className="mt-0.5 text-meta" />
          <span className="flex flex-col">
            <strong className="text-14 font-semibold">{a.caixa.tituloCurto}</strong>
            <span className="text-13 text-meta">{a.caixa.detalheCurto}</span>
          </span>
        </div>
      </section>

      {/* UX-17: os avisos logo abaixo da situação, antes das vendas. */}
      {data.alerts.length > 0 && (
        <Card as="section" radius={18} aria-labelledby="m-at" className="flex flex-col px-[18px] pt-[18px] pb-1.5">
          <h2 id="m-at" className="m-0 mb-1.5 text-15 font-semibold">
            Precisa de atenção
          </h2>
          {data.alerts.map((al) => (
            <Link
              key={al.title}
              to={al.to}
              className="flex min-h-11 items-center gap-3 border-t border-line-3 py-3 text-ink no-underline hover:text-ink"
            >
              <ToneIcon tone={al.tone} icon={al.icon} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-14 font-semibold">{al.title}</span>
                <span className="text-13 text-support">{al.textShort}</span>
              </span>
              <Icon name="chevronDireita" size={18} className="text-icon" />
            </Link>
          ))}
        </Card>
      )}

      {fin && (
        <>
      {/* Celular: período numa lista suspensa; "Outras datas" abre o calendário. */}
      <SelectField
        label="Período"
        value={period}
        onChange={(e) => (e.target.value === 'outro' ? onOutrasDatas() : setPeriod(e.target.value as Periodo))}
        options={[
          ...PERIOD_ORDER.map((k) => ({ value: k, label: PERIOD_LABEL[k] })),
          { value: 'outro', label: period === 'outro' ? rotuloDatas(p) : 'Outras datas…' },
        ]}
      />

      <Card as="section" radius={18} aria-labelledby="m-fat" aria-busy={buscando} className={cx('flex flex-col gap-4 px-[18px] py-5 transition-opacity', buscando && 'opacity-60')}>
        <div className="flex flex-col gap-1.5">
          <h2 id="m-fat" className="m-0 text-14 font-semibold text-support">
            Faturamento, {p.short}
          </h2>
          <span className="font-display text-40 leading-none font-semibold tracking-[-0.02em]">
            <Contagem valor={p.faturamento} chave={chaveDoPeriodo(p)} formato={brl} />
          </span>
          <span className="flex items-start gap-1.5 text-14 text-ok-ink">
            <Icon name="setaCima" size={16} className="mt-0.5" />
            <span>
              <strong className="font-semibold">{p.comparacao}</strong> <span className="text-support">{p.comparacaoTexto}</span>
            </span>
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col rounded-12 bg-subtle px-3 py-2.5">
            <span className="text-13 text-meta">Pedidos</span>
            <span className="text-20 font-semibold">
              <Contagem valor={p.pedidos} chave={chaveDoPeriodo(p)} formato={(v) => int(Math.round(v))} />
            </span>
          </div>
          <div className="flex flex-col rounded-12 bg-subtle px-3 py-2.5">
            <span className="text-13 text-meta">Ticket médio</span>
            <span className="text-20 font-semibold">
              <Contagem valor={ticketMedio(p)} chave={chaveDoPeriodo(p)} formato={brl} />
            </span>
          </div>
        </div>
        <div className="flex flex-col">
          {p.turnos.map((t) => (
            <div key={t.nome} className="flex items-center justify-between gap-2.5 border-t border-line-2 py-3">
              <div className="flex flex-col">
                <span className="font-semibold">
                  {t.nome} <span className="font-normal text-meta">{t.sub}</span>
                </span>
                <span className="flex items-center gap-1.5 text-13 text-meta">
                  {t.live && <span aria-hidden className="size-2 rounded-full bg-gold" />}
                  {t.status ?? `${participacao(t.valor, p.faturamento)}% do faturamento`}
                </span>
              </div>
              <div className="flex flex-col items-end">
                <span className="text-16 font-semibold">{brl(t.valor)}</span>
                <span className="text-13 text-meta">{int(t.pedidos)} pedidos</span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card as="section" radius={18} aria-labelledby="m-chart" className="flex flex-col gap-3 p-[18px]">
        <div className="flex flex-col gap-0.5">
          <h2 id="m-chart" className="m-0 text-15 font-semibold">
            {p.chartTitle}
          </h2>
          {best && best.value !== null && (
            <span className="text-13 text-support">
              {bestLabel}
              {best.label}, {brl(best.value)}
            </span>
          )}
        </div>
        <SalesChart key={chaveDoPeriodo(p)} period={p} compact />
      </Card>

      <Card as="section" radius={18} aria-labelledby="m-rec" className="flex flex-col gap-3.5 p-[18px]">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="m-rec" className="m-0 text-15 font-semibold">
            Recebido
          </h2>
          <strong className="font-semibold">{brl(receb.total)}</strong>
        </div>
        <ReceivedBars key={chaveDoPeriodo(p)} rows={receb.rows} />
        {p.emAberto > 0 && (
          <div className="flex justify-between gap-2 rounded-10 bg-[#F7F4F3] px-3 py-2.5 text-14">
            <span className="text-body">Em aberto, ainda não pago</span>
            <strong className="font-semibold">{brl(p.emAberto)}</strong>
          </div>
        )}
      </Card>
        </>
      )}


      <Card as="section" radius={18} aria-labelledby="m-agora" className="flex flex-col gap-3.5 p-[18px]">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="m-agora" className="m-0 text-15 font-semibold">
            Pedidos em andamento
          </h2>
          <span className="text-13 text-meta">{data.pipeline.reduce((s, x) => s + x.count, 0)} agora</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {data.pipeline.map((s) => (
            <Link
              key={s.label}
              to="/pedidos"
              className={cx(
                'flex min-h-11 flex-col gap-0.5 rounded-12 border px-3 py-2.5 no-underline',
                s.tone === 'warning' ? 'border-warn-line bg-warn-surface' : 'border-line-2 bg-surface',
              )}
            >
              <span className="flex items-center gap-1.5 text-13 text-body">
                <Dot tone={s.tone} />
                {s.labelShort}
              </span>
              <span className="text-22 font-semibold text-ink">{s.count}</span>
            </Link>
          ))}
        </div>
        <div className="flex flex-col">
          {data.orders.slice(0, 3).map((o) => (
            <Link
              key={o.id}
              to={`/pedidos?pedido=${o.id}`}
              className="flex flex-col gap-1.5 border-t border-line-3 py-3 text-ink no-underline hover:text-ink"
            >
              <span className="flex justify-between gap-2">
                <strong className="font-semibold">
                  {o.numero} <span className="font-medium">{o.tipo}</span>
                </strong>
                <strong className="font-semibold">{brl(o.valor)}</strong>
              </span>
              <span className="text-13 text-support">
                {o.itens}
                {o.tipo === 'Delivery' || o.tipo === 'Balcão' ? `. ${o.quem}` : ''}
              </span>
              <span className="flex items-center justify-between gap-2">
                <StatusPill tone={o.tone}>{o.situacao}</StatusPill>
                <span className="text-13 text-meta">{o.tempoCurto}</span>
              </span>
            </Link>
          ))}
        </div>
        <ButtonLink to="/pedidos" variant="quiet" className="text-14">
          Ver todos os pedidos
        </ButtonLink>
      </Card>

      {fin && (
      <MoneyBand aria-labelledby="m-fin" className="-mx-1 mt-1 flex flex-col gap-3 px-3 pt-4 pb-3">
        <div className="flex flex-col gap-0.5 px-1.5">
          <h2 id="m-fin" className="m-0 font-display text-20 font-semibold">
            Financeiro
          </h2>
          <p className="m-0 text-13 text-body">O que está registrado no sistema. Saldo real, só no extrato do banco.</p>
        </div>
        <div className="flex flex-col gap-2.5 rounded-16 bg-surface p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="m-0 text-15 font-semibold">Contas a pagar até {data.bills.ateCurto}</h3>
            <strong className="font-semibold">{brl(totalBills)}</strong>
          </div>
          {data.bills.groups.map((g) => (
            <div key={g.title} className="flex flex-col">
              <div className="flex items-center justify-between gap-2 border-t border-line-2 pt-2.5 pb-1.5">
                <span className="flex flex-wrap items-center gap-1.5">
                  {g.late && (
                    <Tag tone="danger" icon="alerta">
                      Vencida
                    </Tag>
                  )}
                  <strong className="text-14 font-semibold">{g.titleShort}</strong>
                </span>
                <span className="text-13 whitespace-nowrap text-meta">
                  {g.rows.length > 1 ? `${g.rows.length} contas, ${brl(totalGrupo(g))}` : brl(totalGrupo(g))}
                </span>
              </div>
              {g.rows.map((r) => (
                <div key={r.fornecedor} className="flex items-center gap-2.5 py-2">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-14 font-medium">{r.fornecedor}</span>
                    <span className="text-13 text-meta">{r.descricao.replace('Boleto, ', '')}</span>
                  </span>
                  <span className="text-14 font-semibold whitespace-nowrap">{brl(r.valor)}</span>
                </div>
              ))}
            </div>
          ))}
          <ButtonLink to="/financeiro/contas" variant="primary" className="text-14">
            Ver contas a pagar
          </ButtonLink>
        </div>
        <ProjectionCard data={data} compact />
        <ResultCard p={p} compact />
      </MoneyBand>
      )}
    </div>
  );
}

/* ---------------------------------- Saldo informado ---------------------------------- */

/** "De 10/11 a 16/11" vira "10/11 a 16/11" no botão; um dia só, "Dia 10/11". */
const rotuloDatas = (p: SalesPeriod) => p.subtitle.replace(/^De /, '');

/** Hoje em São Paulo, AAAA-MM-DD. */
const hojeLocal = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const paraBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const paraIso = (br: string) => `${br.slice(6, 10)}-${br.slice(3, 5)}-${br.slice(0, 2)}`;
const somarDias = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** "Outras datas": escolhe o intervalo e carrega as vendas dele, comparadas com o período anterior do mesmo tamanho. */
function DatasDialog({ open, onClose, onCarregado }: { open: boolean; onClose: () => void; onCarregado: (p: SalesPeriod) => void }) {
  const hoje = hojeLocal();
  // Na tela as datas são "dd/mm/aaaa" (DateField); para o servidor, AAAA-MM-DD.
  const [deBr, setDe] = useState(() => paraBr(somarDias(hojeLocal(), -6)));
  const [ateBr, setAte] = useState(() => paraBr(hoje));
  const de = isValidDate(deBr) ? paraIso(deBr) : '';
  const ate = isValidDate(ateBr) ? paraIso(ateBr) : '';
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);

  const ver = async () => {
    if (!de || !ate) return setErro('Escolha as duas datas, como 01/12/2026.');
    if (de > ate) return setErro('A data inicial vem antes da final.');
    if (ate > hoje) return setErro('A data final não pode passar de hoje.');
    if (somarDias(de, 366) <= ate) return setErro('Escolha um período de até um ano.');
    setErro('');
    setCarregando(true);
    try {
      onCarregado(await services.painel.getPeriodo(de, ate));
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível carregar o período.');
    } finally {
      setCarregando(false);
    }
  };

  const atalho = (dias: number) => {
    setDe(paraBr(somarDias(hoje, -(dias - 1))));
    setAte(paraBr(hoje));
    setErro('');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Outras datas"
      subtitle="As vendas do período, comparadas com o período anterior do mesmo tamanho."
      footer={
        <>
          <Button onClick={onClose}>Voltar</Button>
          <Button variant="primary" loading={carregando} onClick={() => void ver()}>
            Ver vendas
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <DateField label="De" value={deBr} max={paraBr(hoje)} onChange={(e) => setDe(e.target.value)} />
          <DateField label="Até" value={ateBr} max={paraBr(hoje)} onChange={(e) => setAte(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            [7, 'Últimos 7 dias'],
            [15, 'Últimos 15 dias'],
            [30, 'Últimos 30 dias'],
            [90, 'Últimos 90 dias'],
          ].map(([n, rotulo]) => (
            <Button key={n} size="sm" onClick={() => atalho(Number(n))}>
              {rotulo}
            </Button>
          ))}
        </div>
        {erro && (
          <span role="alert" className="text-14 font-semibold text-bad-ink">
            {erro}
          </span>
        )}
      </div>
    </Modal>
  );
}

function SaldoDialog({ open, onClose, atual, onSaved }: { open: boolean; onClose: () => void; atual: number; onSaved: () => void }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const v = parseBRL(text);
    if (v === null || v < 0) {
      setError('Informe o saldo que aparece no extrato do banco.');
      return;
    }
    setSaving(true);
    await services.painel.informarSaldo(v);
    setSaving(false);
    setText('');
    setError('');
    toast.show({ message: `Saldo informado atualizado para ${brl(v)}. Continua sendo estimativa.` });
    onSaved();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Atualizar saldo informado"
      subtitle={`Conta principal. Último valor: ${brl(atual)}.`}
      footer={
        <>
          <Button onClick={onClose}>Voltar</Button>
          <Button variant="primary" loading={saving} onClick={save}>
            Salvar saldo
          </Button>
        </>
      }
    >
      <MoneyField
        label="Saldo no extrato do banco"
        placeholder="0,00"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setError('');
        }}
        error={error || undefined}
        hint="Usado só para a projeção. O sistema não acessa o banco."
      />
    </Modal>
  );
}
