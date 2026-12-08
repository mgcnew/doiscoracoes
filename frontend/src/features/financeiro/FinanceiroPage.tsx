import { useState } from 'react';
import { Link } from 'react-router';
import { Button, Card, Checkbox, DateField, EstimateCard, FiltroResponsivo, Icon, IconButton, Modal, MoneyField, SelectField, StatusPill, TextField, useToast } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { useUser } from '@/app/session';
import { services } from '@/services';
import { SALDO_DESATUALIZADO_DIAS, billStatus, isPaid, matchesBill, pendentes, proximos7, soma, vencidas, type Bill, type BillFilter, type ContaReceber } from '@/domain/financeiro';
import { brl, brlInput, parseBRL } from '@/lib/format';
import { hojeDdMmAaaa, isValidDate } from '@/lib/date';
import { BANCOS } from '@/domain/bancos';
import { SeloConta } from './SeloConta';
import { comSelo } from './comSelo';
import { cx } from '@/lib/cx';
import { ContaForm, CorrigirContaForm, DespesaForm } from '../cadastros/FinanceiroForms';
import { useFinanceiro } from './useFinanceiro';
import { MaquininhaTab } from './MaquininhaTab';
import { RepassesTab } from './RepassesTab';
import { PagarSalarioDialog } from './PagarSalario';
import { useBillActions } from './useBillActions';
import { useCarregando } from '@/hooks/useLive';
import { EsqueletoPagina } from '@/components/ui/Esqueleto';

type Tab = 'pagar' | 'receber' | 'despesas' | 'bancos' | 'maquininha' | 'equipe';
const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'pagar', label: 'Contas a pagar' },
  { id: 'receber', label: 'Contas a receber' },
  { id: 'despesas', label: 'Despesas' },
  { id: 'bancos', label: 'Contas bancárias' },
  { id: 'maquininha', label: 'Maquininha' },
  { id: 'equipe', label: 'Serviço e gorjeta' },
];
const FILTERS: Array<{ id: BillFilter; label: string }> = [
  { id: 'vencidas', label: 'Vencidas' },
  { id: 'sete', label: 'Até 7 dias' },
  { id: 'todas', label: 'Todas pendentes' },
  { id: 'pagas', label: 'Pagas agora' },
];

/** Até a primeira carga chegar, o esqueleto da tela (e não "nada cadastrado"). */
export function FinanceiroPage() {
  const carregando = useCarregando(services.financeiro);
  return carregando ? <EsqueletoPagina formato="cartoes" titulo="Financeiro" /> : <FinanceiroPageConteudo />;
}

function FinanceiroPageConteudo() {
  const { bills, banks, pagoNoMes, receber, despesasMes, movimentosBanco } = useFinanceiro();
  const [recebendo, setRecebendo] = useState<ContaReceber | null>(null);
  const [transferindo, setTransferindo] = useState(false);
  const [novaConta, setNovaConta] = useState(false);
  // FNC-003: corrigir ou cancelar conta sem pagamento (a de salário muda pela ficha).
  const [corrigindo, setCorrigindo] = useState<Bill | null>(null);
  const podeCorrigir = (b: Bill) => !b.funcionarioId;
  const [trocandoBanco, setTrocandoBanco] = useState<string | null>(null);
  const [ajustando, setAjustando] = useState<string | null>(null);
  const [retirando, setRetirando] = useState(false);
  const user = useUser();
  const [tab, setTab] = useState<Tab>('pagar');
  const [filter, setFilter] = useState<BillFilter>('sete');
  const [paying, setPaying] = useState<Bill | null>(null);
  // FUN-004: a conta de salário, para os proprietários, abre o "Pagar salário" com o que o funcionário deve.
  const [pagandoSalario, setPagandoSalario] = useState<Bill | null>(null);
  const salarioComDesconto = (b: Bill) => !!b.funcionarioId && user.profile === 'proprietario';
  const abrirPagamento = (b: Bill) => (salarioComDesconto(b) ? setPagandoSalario(b) : setPaying(b));
  const rotuloPagar = (b: Bill) => (salarioComDesconto(b) ? 'Pagar salário' : 'Marcar como paga');
  const [form, setForm] = useState<'despesa' | 'conta' | null>(null);
  const [saldoBank, setSaldoBank] = useState<string | null>(null);
  const { copy } = useBillActions();

  const shown = bills.filter((b) => matchesBill(b, filter));

  return (
    <Page className="xl:px-9 xl:pb-10">
      <PageHeader
        title="Financeiro"
        description="Compromissos e despesas registrados. Saldos de banco aparecem como informados, nunca como confirmados."
        actions={
          <>
            <Button onClick={() => setForm('despesa')}>Registrar despesa</Button>
            <Button variant="primary" icon="novo" onClick={() => setForm('conta')}>
              Nova conta a pagar
            </Button>
          </>
        }
      />
      {/* Celular: as seis seções numa lista suspensa; no desktop, as abas. */}
      <SelectField label="Seção" value={tab} onChange={(e) => setTab(e.target.value as Tab)} options={TABS.map((t) => ({ value: t.id, label: t.label }))} wrapperClassName="md:hidden" />
      <div role="tablist" aria-label="Seções do financeiro" className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 max-md:hidden md:mx-0 md:px-0">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={t.id === tab}
            onClick={() => setTab(t.id)}
            className={cx(
              '-mb-px h-[46px] flex-none border-0 border-b-[3px] bg-transparent px-3.5 text-15 whitespace-nowrap',
              t.id === tab ? 'border-wine font-semibold text-ink' : 'border-transparent font-medium text-support',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'pagar' && (
        <div role="tabpanel" className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2.5 md:gap-3 md:[grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
            <Card radius={14} className="flex flex-col border-bad-line px-3.5 py-3 md:px-4 md:py-3.5">
              <span className="flex items-center gap-1.5 text-13 font-semibold text-bad-ink">
                <Icon name="alerta" size={14} />
                Vencido
              </span>
              <strong className="text-18 font-semibold tabular-nums md:text-22">{brl(soma(vencidas(bills)))}</strong>
            </Card>
            <Summary label="A pagar nos próximos 7 dias" value={brl(soma(proximos7(bills)))} />
            <Summary label="Total pendente" value={brl(soma(pendentes(bills)))} />
            <Summary label={`Pago em ${despesasMes.mes}`} value={brl(pagoNoMes)} />
          </div>
          <FiltroResponsivo label="Mostrar" value={filter} onChange={setFilter} options={FILTERS.map((f) => ({ value: f.id, label: f.label, count: bills.filter((b) => matchesBill(b, f.id)).length }))}>
          <div role="group" aria-label="Filtrar contas" className="flex flex-wrap gap-2">
            {FILTERS.map((f) => {
              const on = f.id === filter;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setFilter(f.id)}
                  className={cx('flex h-10 items-center gap-2 rounded-full border px-3.5 text-14', on ? 'border-ink bg-ink font-semibold text-white' : 'border-line bg-surface font-medium text-ink')}
                >
                  {f.label}
                  <span className={cx('rounded-full px-[7px] py-px text-12 font-bold', on ? 'bg-white/20' : 'bg-chip text-body')}>{bills.filter((b) => matchesBill(b, f.id)).length}</span>
                </button>
              );
            })}
          </div>
          </FiltroResponsivo>
          {/* Celular: uma conta por cartão, com o valor e a ação à mão. */}
          <Card className="px-4 py-1 md:hidden">
            {shown.length === 0 && <p className="m-0 py-8 text-center text-meta">{filter === 'pagas' ? 'Nenhuma conta marcada como paga agora.' : 'Nenhuma conta neste filtro.'}</p>}
            <ul className="m-0 list-none p-0">
              {shown.map((b) => {
                const st = billStatus(b);
                return (
                  <li key={b.id} className="flex flex-col gap-2 border-b border-line-3 py-3 last:border-b-0">
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate font-semibold">{b.fornecedor}</span>
                        <span className="truncate text-13 text-meta">
                          {b.data} · {b.categoria}
                          {b.descricao ? ` · ${b.descricao}` : ''}
                        </span>
                      </span>
                      <span className="flex flex-none flex-col items-end gap-1">
                        <strong className="font-bold tabular-nums">{brl(b.valor)}</strong>
                        <StatusPill tone={st.tone}>{st.label}</StatusPill>
                      </span>
                    </div>
                    {!isPaid(b) && b.pago ? <span className="text-13 text-meta">De {brl(b.total ?? b.valor)}, já pago {brl(b.pago)}</span> : null}
                    {!isPaid(b) && (
                      <span className="flex gap-2">
                        <Button size="sm" className="flex-1 rounded-10" onClick={() => abrirPagamento(b)}>
                          {rotuloPagar(b)}
                        </Button>
                        {podeCorrigir(b) && (
                          <Button size="sm" variant="quiet" className="rounded-10" aria-label={`Corrigir a conta de ${b.fornecedor}`} onClick={() => setCorrigindo(b)}>
                            Corrigir
                          </Button>
                        )}
                        {b.boleto && <IconButton icon="copiar" size={40} iconSize={16} className="rounded-10 text-body" label="Copiar linha digitável" onClick={() => void copy(b)} />}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
          <Card className="overflow-x-auto px-4 py-1.5 max-md:hidden">
            <table className="w-full min-w-[820px] border-collapse text-14">
              <thead>
                <tr>
                  {['Vencimento', 'Fornecedor ou descrição', 'Categoria', 'Valor', 'Situação'].map((h) => (
                    <th key={h} scope="col" className={cx('border-b border-line-2 px-2 py-3 text-13 font-semibold text-meta', h === 'Valor' ? 'text-right' : 'text-left')}>
                      {h}
                    </th>
                  ))}
                  <th scope="col" className="relative border-b border-line-2 px-2 py-3">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-meta">
                      {filter === 'pagas' ? 'Nenhuma conta marcada como paga agora.' : 'Nenhuma conta neste filtro.'}
                    </td>
                  </tr>
                )}
                {shown.map((b) => {
                  const st = billStatus(b);
                  return (
                    <tr key={b.id} className="hover:bg-[#FBF9F8]">
                      <td className="border-b border-line-3 px-2 py-3 whitespace-nowrap">
                        <span className="flex flex-col">
                          <strong className="font-semibold">{b.data}</strong>
                          <span className="text-13 text-meta">{b.dia}</span>
                        </span>
                      </td>
                      <td className="border-b border-line-3 px-2 py-3">
                        <span className="flex flex-col">
                          <span className="font-semibold">{b.fornecedor}</span>
                          <span className="text-13 text-meta">{b.descricao}</span>
                        </span>
                      </td>
                      <td className="border-b border-line-3 px-2 py-3 text-body">{b.categoria}</td>
                      <td className="border-b border-line-3 px-2 py-3 text-right whitespace-nowrap">
                        <span className="flex flex-col items-end">
                          <strong className="font-bold">{brl(b.valor)}</strong>
                          {!isPaid(b) && b.pago ? <span className="text-13 text-meta">de {brl(b.total ?? b.valor)}, já pago {brl(b.pago)}</span> : null}
                        </span>
                      </td>
                      <td className="border-b border-line-3 px-2 py-3">
                        <StatusPill tone={st.tone}>{st.label}</StatusPill>
                      </td>
                      <td className="border-b border-line-3 p-2 text-right whitespace-nowrap">
                        <span className="inline-flex gap-1.5">
                          {b.boleto && !isPaid(b) && <IconButton icon="copiar" size={40} iconSize={16} className="rounded-10 text-body" label="Copiar linha digitável" onClick={() => void copy(b)} />}
                          {podeCorrigir(b) && (
                            <Button size="sm" variant="quiet" className="rounded-10" aria-label={`Corrigir a conta de ${b.fornecedor}`} onClick={() => setCorrigindo(b)}>
                              Corrigir
                            </Button>
                          )}
                          {!isPaid(b) && (
                            <Button size="sm" className="rounded-10" onClick={() => abrirPagamento(b)}>
                              {rotuloPagar(b)}
                            </Button>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {tab === 'receber' && (
        <Card role="tabpanel" className="flex max-w-[860px] flex-col gap-1 px-5 py-[18px]">
          <h2 className="m-0 mb-2 text-16 font-semibold">Valores a receber</h2>
          {receber.map((r) => (
            <div key={r.desc} className="flex items-center justify-between gap-3 border-t border-line-3 py-3">
              <span className="flex flex-col">
                <span className="font-semibold">{r.nome}</span>
                <span className="text-13 text-meta">{r.desc}</span>
              </span>
              <span className="flex items-center gap-3">
                <span className="flex flex-col items-end">
                  <strong className="font-bold whitespace-nowrap">{brl(r.valor)}</strong>
                  <span className="text-13 whitespace-nowrap text-meta">{r.quando}</span>
                </span>
                {r.id && (
                  <Button size="sm" className="rounded-10" onClick={() => setRecebendo(r)}>
                    Receber
                  </Button>
                )}
              </span>
            </div>
          ))}
          {receber.length === 0 && <p className="m-0 py-4 text-center text-14 text-meta">Nada a receber. O fiado aparece aqui quando um proprietário deixa a conta de um cliente para depois.</p>}
        </Card>
      )}

      {tab === 'despesas' && (
        <div role="tabpanel" className="flex flex-wrap items-start gap-5">
          <Card as="section" className="flex w-full flex-[2_1_520px] flex-col gap-3.5 p-[22px]">
            <div className="flex flex-col gap-0.5">
              <h2 className="m-0 text-16 font-semibold">Quanto já gastamos em {despesasMes.mes}</h2>
              <span className="font-display text-40 font-semibold">{brl(despesasMes.total)}</span>
              <span className="text-14 text-body">Despesas do mês, pagas ou não.</span>
            </div>
            {despesasMes.categorias.map((c) => {
              const max = despesasMes.categorias[0]?.valor ?? 1;
              return (
                <div key={c.nome} className="flex flex-col gap-1.5">
                  <div className="flex justify-between gap-2 text-14">
                    <span>
                      {c.nome} <span className="text-meta">{c.tipo}</span>
                    </span>
                    <span className="whitespace-nowrap">
                      <strong className="font-semibold">{brl(c.valor)}</strong> <span className="text-meta">{despesasMes.total ? Math.round((c.valor / despesasMes.total) * 100) : 0}%</span>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-[4px] bg-bar-bg">
                    <div className="h-2 rounded-[4px] bg-wine" style={{ width: `${((c.valor / max) * 100).toFixed(1)}%` }} />
                  </div>
                </div>
              );
            })}
          </Card>
          <section className="flex w-full flex-[1_1_280px] flex-col gap-3">
            <Card className="flex flex-col gap-2 p-[18px] text-14">
              <Line label="Despesas fixas" value={brl(despesasMes.fixas)} />
              <Line label="Despesas variáveis" value={brl(despesasMes.variaveis)} />
              <Line label="Ainda não pagas" value={brl(despesasMes.naoPagas)} className="border-t border-line-2 pt-2" />
            </Card>
            <Card className="flex flex-col gap-1.5 p-[18px]">
              <span className="text-14 font-semibold">Pequenas despesas pagas pelo caixa</span>
              <span className="text-14 text-body">
                {despesasMes.caixa.saidas} saídas em {despesasMes.mes}, {brl(despesasMes.caixa.total)}.
                {despesasMes.caixa.maisFrequente ? ` ${despesasMes.caixa.maisFrequente} foi a mais frequente (${despesasMes.caixa.vezes} vezes).` : ''}
              </span>
              <Link to="/caixa" className="tap text-14 font-semibold no-underline">
                Ver saídas do caixa
              </Link>
            </Card>
          </section>
        </div>
      )}

      {tab === 'bancos' && (
        <div role="tabpanel" className="flex flex-col gap-4">
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))' }}>
            {banks.map((k) => {
              const stale = k.diasDesde > SALDO_DESATUALIZADO_DIAS;
              return (
                <EstimateCard key={k.id} className="flex flex-col gap-0.5 p-[18px]">
                  <span className="mb-1.5 flex items-center gap-2.5">
                    <SeloConta conta={k} tamanho={36} />
                    <span className="min-w-0 flex-1 truncate font-semibold">{k.nome}</span>
                    {user.profile === 'proprietario' && (
                      <button type="button" onClick={() => setTrocandoBanco(k.id)} className="tap h-9 border-0 bg-transparent px-1 text-13 font-semibold text-info-ink">
                        Trocar banco
                      </button>
                    )}
                  </span>
                  {k.calculado !== undefined && (
                    <>
                      <span className="text-13 font-semibold text-body">Saldo calculado pelo sistema</span>
                      <strong className="font-display text-28 font-semibold">{brl(k.calculado)}</strong>
                    </>
                  )}
                  <span className="text-13 font-semibold text-info-ink">Saldo informado</span>
                  <strong className={cx('font-display font-semibold', k.calculado !== undefined ? 'text-20' : 'text-28')}>{k.informadoEm === 'nunca' ? '—' : brl(k.saldo)}</strong>
                  <span className={cx('text-13', stale ? 'font-semibold text-warn-ink' : 'text-body')}>
                    {k.informadoEm === 'nunca'
                      ? 'Ainda não informado. Digite o saldo do extrato para comparar.'
                      : stale
                      ? `Informado em ${k.informadoEm}, há ${k.diasDesde} dias. Atualize antes de decidir.`
                      : `Informado${k.informadoPor ? ` por ${k.informadoPor}` : ''} em ${k.informadoEm}`}
                  </span>
                  <span className="mt-1 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSaldoBank(k.id)}
                      className="h-10 rounded-10 border border-est-line-2 bg-surface px-3 text-14 font-semibold text-info-ink hover:bg-info-bg"
                    >
                      Informar saldo de hoje
                    </button>
                    {user.profile === 'proprietario' && k.calculado !== undefined && (
                      <button type="button" onClick={() => setAjustando(k.id)} className="h-10 rounded-10 border border-line bg-surface px-3 text-14 font-semibold text-body">
                        Ajustar saldo
                      </button>
                    )}
                  </span>
                </EstimateCard>
              );
            })}
          </div>
          <Card as="section" className="flex flex-col gap-1 px-5 py-[18px]">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="m-0 mb-2 text-16 font-semibold">Transferências e retiradas registradas</h2>
              <span className="flex flex-wrap gap-2">
                {user.profile === 'proprietario' && (
                  <>
                    <Button size="sm" className="rounded-10" onClick={() => setNovaConta(true)}>
                      Nova conta
                    </Button>
                    <Button size="sm" className="rounded-10" onClick={() => setRetirando(true)}>
                      Retirada pessoal
                    </Button>
                  </>
                )}
                <Button size="sm" className="rounded-10" disabled={banks.length < 2} onClick={() => setTransferindo(true)}>
                  Transferir entre contas
                </Button>
              </span>
            </div>
            {movimentosBanco.map((m) => (
              <div key={m.desc} className="flex justify-between gap-3 border-t border-line-3 py-3">
                <span className="flex flex-col">
                  <span className="font-semibold">{m.tipo}</span>
                  <span className="text-13 text-meta">{m.desc}</span>
                </span>
                <strong className="font-bold whitespace-nowrap">{brl(m.valor)}</strong>
              </div>
            ))}
          </Card>
        </div>
      )}

      {tab === 'maquininha' && <MaquininhaTab />}
      {tab === 'equipe' && <RepassesTab />}

      <PayDialog bill={paying} onClose={() => setPaying(null)} />
      {pagandoSalario && <PagarSalarioDialog bill={pagandoSalario} onClose={() => setPagandoSalario(null)} />}
      {ajustando && <AjusteDialog bankId={ajustando} onClose={() => setAjustando(null)} />}
      {retirando && <RetiradaDialog onClose={() => setRetirando(false)} />}
      {recebendo && <ReceberDialog conta={recebendo} onClose={() => setRecebendo(null)} />}
      {transferindo && <TransferDialog onClose={() => setTransferindo(false)} />}
      {novaConta && <NovaContaDialog onClose={() => setNovaConta(false)} />}
      {corrigindo && <CorrigirContaForm conta={corrigindo} onClose={() => setCorrigindo(null)} />}
      {trocandoBanco && <BancoDialog bankId={trocandoBanco} onClose={() => setTrocandoBanco(null)} />}
      <SaldoDialog bankId={saldoBank} onClose={() => setSaldoBank(null)} />
      <DespesaForm open={form === 'despesa'} onClose={() => setForm(null)} />
      <ContaForm open={form === 'conta'} onClose={() => setForm(null)} />
    </Page>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <Card radius={14} className="flex flex-col px-3.5 py-3 md:px-4 md:py-3.5">
      <span className="text-13 text-support">{label}</span>
      <strong className="text-18 font-semibold tabular-nums md:text-22">{value}</strong>
    </Card>
  );
}

function Line({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={cx('flex justify-between', className)}>
      <span className="text-body">{label}</span>
      <strong className="font-semibold">{value}</strong>
    </div>
  );
}

/** "Marcar como paga" com valor, data e conta de saída. Desfazer pela mensagem rápida. */
export function PayDialog({ bill, onClose }: { bill: Bill | null; onClose: () => void }) {
  const toast = useToast();
  const { origens, banks } = useFinanceiro();
  const [valor, setValor] = useState('');
  const [data, setData] = useState(hojeDdMmAaaa);
  const [escolhida, setConta] = useState('');
  const conta = escolhida || origens[0]?.value || 'caixa';
  const nomeConta = origens.find((o) => o.value === conta)?.label ?? conta;
  const [error, setError] = useState('');
  const [lastId, setLastId] = useState<string | null>(null);

  if (bill && bill.id !== lastId) {
    setLastId(bill.id);
    setValor(brlInput(bill.valor));
    setError('');
  }
  if (!bill) return null;

  const confirm = async () => {
    const v = parseBRL(valor);
    if (v === null || v <= 0) return setError('Informe o valor pago.');
    if (!isValidDate(data)) return setError('Use a data no formato dd/mm/aaaa.');
    try {
      await services.financeiro.marcarPaga(bill.id, conta, data, v);
    } catch (e) {
      return setError(e instanceof Error ? e.message : 'Não foi possível registrar o pagamento.');
    }
    const parcial = v < bill.valor;
    toast.show({
      message: `${bill.fornecedor}: ${brl(v)} ${parcial ? `pagos, faltam ${brl(bill.valor - v)}` : 'pago'}. Saiu de ${nomeConta.toLowerCase()}.`,
      undo: () => void services.financeiro.desmarcarPaga(bill.id),
    });
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Marcar como paga"
      width={460}
      footer={
        <>
          <Button className="h-12 px-[18px]" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" className="h-12 px-5" onClick={() => void confirm()}>
            Confirmar pagamento
          </Button>
        </>
      }
    >
      <p className="m-0 text-body">
        {bill.fornecedor}, {bill.descricao.toLowerCase()}. Venceu ou vence em {bill.data}.
      </p>
      <div className="grid grid-cols-2 gap-2.5">
        <MoneyField label="Valor pago agora" value={valor} onChange={(e) => setValor(e.target.value)} className="font-semibold" />
        <DateField label="Data do pagamento" value={data} onChange={(e) => setData(e.target.value)} />
      </div>
      <SelectField label="Saiu de qual conta" value={conta} onChange={(e) => setConta(e.target.value)} options={comSelo(origens, banks)} error={error || undefined} />
      <p className="m-0 text-13 text-support">Pode pagar só uma parte: o resto continua em aberto, com o mesmo vencimento.</p>
    </Modal>
  );
}

function SaldoDialog({ bankId, onClose }: { bankId: string | null; onClose: () => void }) {
  const { banks } = useFinanceiro();
  const user = useUser();
  const toast = useToast();
  const [valor, setValor] = useState('');
  const [error, setError] = useState('');
  const bank = banks.find((b) => b.id === bankId);
  if (!bank) return null;
  const save = async () => {
    const v = parseBRL(valor);
    if (v === null || v < 0) return setError('Informe o saldo do extrato.');
    await services.financeiro.informarSaldo(bank.id, v, user.name);
    toast.show({ message: `Saldo informado da ${bank.nome.toLowerCase()}: ${brl(v)}.` });
    setValor('');
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Saldo de hoje, ${bank.nome.toLowerCase()}`}
      subtitle="Digite o valor que aparece no extrato. O sistema não acessa o banco."
      width={440}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => void save()}>
            Salvar saldo informado
          </Button>
        </>
      }
    >
      <MoneyField label="Saldo no extrato" value={valor} placeholder="0,00" onChange={(e) => setValor(e.target.value)} error={error || undefined} />
    </Modal>
  );
}

/** FIN-006: baixa parcial ou total de um recebível, como o fiado. */
function ReceberDialog({ conta, onClose }: { conta: ContaReceber; onClose: () => void }) {
  const toast = useToast();
  const [valor, setValor] = useState(brlInput(conta.valor));
  const [meio, setMeio] = useState<'dinheiro' | 'pix'>('dinheiro');
  const [error, setError] = useState('');
  const confirm = async () => {
    const v = parseBRL(valor);
    if (v === null || v <= 0) return setError('Informe o valor recebido.');
    if (!conta.id) return;
    try {
      await services.financeiro.receber(conta.id, v, meio);
      toast.show({ message: `${brl(v)} de ${conta.nome} recebidos.` });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível registrar.');
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Receber de ${conta.nome}`}
      subtitle={conta.desc}
      width={440}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => void confirm()}>
            Registrar recebimento
          </Button>
        </>
      }
    >
      <MoneyField label="Valor recebido agora" value={valor} onChange={(e) => setValor(e.target.value)} hint={`Falta receber ${brl(conta.valor)}. Pode ser só uma parte.`} error={error || undefined} />
      <SelectField
        label="Como pagou"
        value={meio}
        onChange={(e) => setMeio(e.target.value === 'pix' ? 'pix' : 'dinheiro')}
        options={[
          { value: 'dinheiro', label: 'Dinheiro, no caixa do turno' },
          { value: 'pix', label: 'Pix, na conta que recebe Pix' },
        ]}
      />
    </Modal>
  );
}

/** FIN-013: uma operação com saída e entrada ligadas; não é receita nem despesa. */
function TransferDialog({ onClose }: { onClose: () => void }) {
  const { banks } = useFinanceiro();
  const toast = useToast();
  const [de, setDe] = useState(banks[0]?.id ?? '');
  const [para, setPara] = useState(banks[1]?.id ?? '');
  const [valor, setValor] = useState('');
  const [desc, setDesc] = useState('');
  const [error, setError] = useState('');
  const opcoes = comSelo(banks.map((b) => ({ value: b.id, label: b.nome })), banks);
  const confirm = async () => {
    const v = parseBRL(valor);
    if (v === null || v <= 0) return setError('Informe o valor.');
    if (de === para) return setError('Escolha contas diferentes.');
    try {
      await services.financeiro.transferir(de, para, v, desc.trim());
      toast.show({ message: `Transferência de ${brl(v)} registrada.` });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível registrar.');
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Transferir entre contas"
      subtitle="Registre depois de fazer a transferência no banco."
      width={440}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => void confirm()}>
            Registrar transferência
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-2.5">
        <SelectField label="De" value={de} onChange={(e) => setDe(e.target.value)} options={opcoes} />
        <SelectField label="Para" value={para} onChange={(e) => setPara(e.target.value)} options={opcoes} />
      </div>
      <MoneyField label="Valor" value={valor} placeholder="0,00" onChange={(e) => setValor(e.target.value)} error={error || undefined} />
      <TextField label="Descrição (opcional)" value={desc} onChange={(e) => setDesc(e.target.value)} />
    </Modal>
  );
}

/** FIN-014: conta financeira com saldo inicial; o sistema calcula o resto pelos lançamentos. */
function NovaContaDialog({ onClose }: { onClose: () => void }) {
  const { banks } = useFinanceiro();
  const toast = useToast();
  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState<'banco' | 'maquininha' | 'outra'>('banco');
  const [banco, setBanco] = useState('');
  const [saldo, setSaldo] = useState('');
  const [desde, setDesde] = useState(hojeDdMmAaaa);
  const [pix, setPix] = useState(banks.length === 0);
  const [maq, setMaq] = useState(false);
  const [error, setError] = useState('');
  const confirm = async () => {
    const v = parseBRL(saldo || '0');
    if (!nome.trim()) return setError('Dê um nome à conta.');
    if (v === null) return setError('Informe o saldo inicial.');
    if (!isValidDate(desde)) return setError('Use a data no formato dd/mm/aaaa.');
    try {
      await services.financeiro.criarConta({ nome: nome.trim(), tipo, saldoInicial: v, desde, recebePix: pix, recebeMaquininha: maq, banco: tipo === 'banco' && banco && banco !== 'outro' ? banco : null });
      toast.show({ message: `${nome.trim()} cadastrada.` });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível cadastrar.');
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Nova conta financeira"
      subtitle="O saldo de partida é o do extrato no dia escolhido. Daí em diante o sistema soma o que for registrado."
      width={460}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => void confirm()}>
            Cadastrar conta
          </Button>
        </>
      }
    >
      <SelectField
        label="Tipo"
        value={tipo}
        onChange={(e) => setTipo(e.target.value as typeof tipo)}
        options={[
          { value: 'banco', label: 'Conta de banco', icone: <SeloConta conta={{ nome: 'Banco', tipo: 'banco' }} tamanho={26} /> },
          { value: 'maquininha', label: 'Conta da maquininha', icone: <SeloConta conta={{ nome: '', tipo: 'maquininha' }} tamanho={26} /> },
          { value: 'outra', label: 'Outra', icone: <SeloConta conta={{ nome: '', tipo: 'outra' }} tamanho={26} /> },
        ]}
      />
      {tipo === 'banco' && (
        <SelectField
          label="Banco"
          value={banco}
          placeholder="Escolha o banco"
          hint="Só para o selo da conta. Banco fora da lista: use “Outro banco”."
          onChange={(e) => {
            const b = BANCOS.find((x) => x.id === e.target.value);
            // Nome vazio: já sugere o nome do banco.
            if (b && !nome.trim()) setNome(b.nome);
            setBanco(e.target.value);
          }}
          options={opcoesBanco(nome)}
        />
      )}
      <TextField label="Nome" value={nome} placeholder="Ex.: Conta principal" onChange={(e) => setNome(e.target.value)} />
      <div className="grid grid-cols-2 gap-2.5">
        <MoneyField label="Saldo inicial" value={saldo} placeholder="0,00" onChange={(e) => setSaldo(e.target.value)} />
        <DateField label="Saldo do dia" value={desde} onChange={(e) => setDesde(e.target.value)} />
      </div>
      <Checkbox checked={pix} onChange={setPix}>
        É nesta conta que cai o Pix dos clientes
      </Checkbox>
      <Checkbox checked={maq} onChange={setMaq}>
        É a conta da maquininha (recebe as vendas no cartão até o repasse)
      </Checkbox>
      {error && (
        <span role="alert" className="text-13 font-medium text-bad-ink">
          {error}
        </span>
      )}
    </Modal>
  );
}

/** Bancos para escolher, cada um com o selo; "Outro banco" usa as iniciais do nome da conta. */
function opcoesBanco(nome: string) {
  return [
    ...BANCOS.map((b) => ({ value: b.id, label: b.nome, icone: <SeloConta conta={{ nome: b.nome, banco: b.id }} tamanho={26} /> })),
    { value: 'outro', label: 'Outro banco', icone: <SeloConta conta={{ nome: nome || 'Outro banco', tipo: 'banco' }} tamanho={26} /> },
  ];
}

/** Troca o banco do selo de uma conta já cadastrada (só aparência). */
function BancoDialog({ bankId, onClose }: { bankId: string; onClose: () => void }) {
  const { banks } = useFinanceiro();
  const toast = useToast();
  const conta = banks.find((b) => b.id === bankId);
  const [banco, setBanco] = useState(conta?.banco ?? 'outro');
  const [error, setError] = useState('');
  if (!conta) return null;
  const salvar = async () => {
    try {
      await services.financeiro.definirBanco(bankId, banco === 'outro' ? null : banco);
      toast.show({ message: `Selo de ${conta.nome} atualizado.` });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.');
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Trocar banco"
      subtitle={`O selo que aparece para ${conta.nome}. Não muda saldos nem lançamentos.`}
      width={420}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => void salvar()}>
            Salvar
          </Button>
        </>
      }
    >
      <div className="flex items-center gap-3">
        <SeloConta conta={{ ...conta, banco: banco === 'outro' ? null : banco, tipo: 'banco' }} tamanho={48} />
        <strong className="text-16 font-semibold">{conta.nome}</strong>
      </div>
      <SelectField label="Banco" value={banco} onChange={(e) => setBanco(e.target.value)} options={opcoesBanco(conta.nome)} />
      {error && (
        <span role="alert" className="text-13 font-medium text-bad-ink">
          {error}
        </span>
      )}
    </Modal>
  );
}

/** FIN-014: ajuste do saldo calculado, só por proprietário e com motivo. */
function AjusteDialog({ bankId, onClose }: { bankId: string; onClose: () => void }) {
  const { banks } = useFinanceiro();
  const toast = useToast();
  const bank = banks.find((b) => b.id === bankId);
  const [valor, setValor] = useState('');
  const [sinal, setSinal] = useState<'mais' | 'menos'>('menos');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const confirm = async () => {
    const v = parseBRL(valor);
    if (v === null || v <= 0) return setError('Informe o valor do ajuste.');
    if (!motivo.trim()) return setError('Diga o motivo, por exemplo uma tarifa do banco.');
    try {
      await services.financeiro.ajustarSaldo(bankId, sinal === 'mais' ? v : -v, motivo.trim());
      toast.show({ message: 'Ajuste registrado.' });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível ajustar.');
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Ajustar saldo, ${bank?.nome.toLowerCase() ?? ''}`}
      subtitle="Para tarifas, juros ou diferenças conferidas com o extrato. Fica no histórico."
      width={440}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => void confirm()}>
            Registrar ajuste
          </Button>
        </>
      }
    >
      <SelectField
        label="Tipo"
        value={sinal}
        onChange={(e) => setSinal(e.target.value === 'mais' ? 'mais' : 'menos')}
        options={[
          { value: 'menos', label: 'Saiu dinheiro (tarifa, diferença)' },
          { value: 'mais', label: 'Entrou dinheiro (juros, diferença)' },
        ]}
      />
      <MoneyField label="Valor" value={valor} placeholder="0,00" onChange={(e) => setValor(e.target.value)} />
      <TextField label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} error={error || undefined} />
    </Modal>
  );
}

/** FIN-012: retirada pessoal de quem está usando, fora da despesa operacional. */
function RetiradaDialog({ onClose }: { onClose: () => void }) {
  const { origens, banks } = useFinanceiro();
  const toast = useToast();
  const [origem, setOrigem] = useState(origens[0]?.value ?? 'caixa');
  const [valor, setValor] = useState('');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const confirm = async () => {
    const v = parseBRL(valor);
    if (v === null || v <= 0) return setError('Informe o valor.');
    if (!motivo.trim()) return setError('Diga o motivo.');
    try {
      await services.financeiro.retirada(origem, v, motivo.trim());
      toast.show({ message: `Retirada de ${brl(v)} registrada.` });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível registrar.');
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Retirada pessoal"
      subtitle="Fica em categoria própria, fora das despesas do restaurante."
      width={440}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => void confirm()}>
            Registrar retirada
          </Button>
        </>
      }
    >
      <SelectField label="De onde saiu" value={origem} onChange={(e) => setOrigem(e.target.value)} options={comSelo(origens, banks)} />
      <MoneyField label="Valor" value={valor} placeholder="0,00" onChange={(e) => setValor(e.target.value)} />
      <TextField label="Motivo" value={motivo} placeholder="Ex.: pró-labore" onChange={(e) => setMotivo(e.target.value)} error={error || undefined} />
    </Modal>
  );
}
