import { useState } from 'react';
import { Link } from 'react-router';
import { Button, Card, EstimateCard, Icon, IconButton, Modal, MoneyField, SelectField, StatusPill, TextField, useToast } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { useUser } from '@/app/session';
import { usePending } from '@/hooks/usePending';
import { services } from '@/services';
import { SALDO_DESATUALIZADO_DIAS, billStatus, isPaid, matchesBill, pendentes, proximos7, soma, vencidas, type Bill, type BillFilter } from '@/domain/financeiro';
import { DESPESAS_MES, MOVIMENTOS_BANCO, PAGO_NOVEMBRO, RECEBER } from '@/mocks/financeiro';
import { brl, brlInput, parseBRL } from '@/lib/format';
import { isValidDate } from '@/lib/date';
import { cx } from '@/lib/cx';
import { ContaForm, DespesaForm } from '../cadastros/FinanceiroForms';
import { useFinanceiro } from './useFinanceiro';
import { useBillActions } from './useBillActions';

type Tab = 'pagar' | 'receber' | 'despesas' | 'bancos';
const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'pagar', label: 'Contas a pagar' },
  { id: 'receber', label: 'Contas a receber' },
  { id: 'despesas', label: 'Despesas' },
  { id: 'bancos', label: 'Contas bancárias' },
];
const FILTERS: Array<{ id: BillFilter; label: string }> = [
  { id: 'vencidas', label: 'Vencidas' },
  { id: 'sete', label: 'Até 7 dias' },
  { id: 'todas', label: 'Todas pendentes' },
  { id: 'pagas', label: 'Pagas agora' },
];

export function FinanceiroPage() {
  const { bills, banks } = useFinanceiro();
  const [tab, setTab] = useState<Tab>('pagar');
  const [filter, setFilter] = useState<BillFilter>('sete');
  const [paying, setPaying] = useState<Bill | null>(null);
  const [form, setForm] = useState<'despesa' | 'conta' | null>(null);
  const [saldoBank, setSaldoBank] = useState<string | null>(null);
  const { copy } = useBillActions();
  const pending = usePending();

  const shown = bills.filter((b) => matchesBill(b, filter));
  const paidNow = soma(bills.filter(isPaid));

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
      <div role="tablist" aria-label="Seções do financeiro" className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 md:mx-0 md:px-0">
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
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))' }}>
            <Card radius={14} className="flex flex-col border-bad-line px-4 py-3.5">
              <span className="flex items-center gap-1.5 text-13 font-semibold text-bad-ink">
                <Icon name="alerta" size={14} />
                Vencido
              </span>
              <strong className="text-22 font-semibold">{brl(soma(vencidas(bills)))}</strong>
            </Card>
            <Summary label="A pagar nos próximos 7 dias" value={brl(soma(proximos7(bills)))} />
            <Summary label="Ainda pendente até 10/12" value={brl(soma(pendentes(bills)))} />
            <Summary label="Pago em novembro" value={brl(PAGO_NOVEMBRO + paidNow)} />
          </div>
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
          <Card className="overflow-x-auto px-4 py-1.5">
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
                      <td className="border-b border-line-3 px-2 py-3 text-right font-bold whitespace-nowrap">{brl(b.valor)}</td>
                      <td className="border-b border-line-3 px-2 py-3">
                        <StatusPill tone={st.tone}>{st.label}</StatusPill>
                      </td>
                      <td className="border-b border-line-3 p-2 text-right whitespace-nowrap">
                        <span className="inline-flex gap-1.5">
                          {b.boleto && !isPaid(b) && <IconButton icon="copiar" size={40} iconSize={16} className="rounded-10 text-body" label="Copiar linha digitável" onClick={() => void copy(b)} />}
                          {!isPaid(b) && (
                            <Button size="sm" className="rounded-10" onClick={() => setPaying(b)}>
                              Marcar como paga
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
          {RECEBER.map((r) => (
            <div key={r.desc} className="flex items-center justify-between gap-3 border-t border-line-3 py-3">
              <span className="flex flex-col">
                <span className="font-semibold">{r.nome}</span>
                <span className="text-13 text-meta">{r.desc}</span>
              </span>
              <span className="flex flex-col items-end">
                <strong className="font-bold whitespace-nowrap">{brl(r.valor)}</strong>
                <span className="text-13 whitespace-nowrap text-meta">{r.quando}</span>
              </span>
            </div>
          ))}
        </Card>
      )}

      {tab === 'despesas' && (
        <div role="tabpanel" className="flex flex-wrap items-start gap-5">
          <Card as="section" className="flex w-full flex-[2_1_520px] flex-col gap-3.5 p-[22px]">
            <div className="flex flex-col gap-0.5">
              <h2 className="m-0 text-16 font-semibold">Quanto já gastamos em novembro</h2>
              <span className="font-display text-40 font-semibold">{brl(DESPESAS_MES.total)}</span>
              <span className="text-14 text-body">Despesas lançadas de 1 a 28/11, pagas ou não.</span>
            </div>
            {DESPESAS_MES.categorias.map((c) => {
              const max = DESPESAS_MES.categorias[0]?.valor ?? 1;
              return (
                <div key={c.nome} className="flex flex-col gap-1.5">
                  <div className="flex justify-between gap-2 text-14">
                    <span>
                      {c.nome} <span className="text-meta">{c.tipo}</span>
                    </span>
                    <span className="whitespace-nowrap">
                      <strong className="font-semibold">{brl(c.valor)}</strong> <span className="text-meta">{Math.round((c.valor / DESPESAS_MES.total) * 100)}%</span>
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
              <Line label="Despesas fixas" value={brl(DESPESAS_MES.fixas)} />
              <Line label="Despesas variáveis" value={brl(DESPESAS_MES.variaveis)} />
              <Line label="Ainda não pagas" value={brl(DESPESAS_MES.naoPagas)} className="border-t border-line-2 pt-2" />
            </Card>
            <Card className="flex flex-col gap-1.5 p-[18px]">
              <span className="text-14 font-semibold">Pequenas despesas pagas pelo caixa</span>
              <span className="text-14 text-body">
                {DESPESAS_MES.caixa.saidas} saídas em novembro, {brl(DESPESAS_MES.caixa.total)}. {DESPESAS_MES.caixa.maisFrequente} foi a mais frequente ({DESPESAS_MES.caixa.vezes} vezes).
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
                  <span className="font-semibold">{k.nome}</span>
                  <span className="text-13 font-semibold text-info-ink">Saldo informado</span>
                  <strong className="font-display text-28 font-semibold">{brl(k.saldo)}</strong>
                  <span className={cx('text-13', stale ? 'font-semibold text-warn-ink' : 'text-body')}>
                    {stale
                      ? `Informado em ${k.informadoEm}, há ${k.diasDesde} dias. Atualize antes de decidir.`
                      : `Informado${k.informadoPor ? ` por ${k.informadoPor}` : ''} em ${k.informadoEm}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSaldoBank(k.id)}
                    className="mt-1 h-10 self-start rounded-10 border border-est-line-2 bg-surface px-3 text-14 font-semibold text-info-ink hover:bg-info-bg"
                  >
                    Informar saldo de hoje
                  </button>
                </EstimateCard>
              );
            })}
          </div>
          <Card as="section" className="flex flex-col gap-1 px-5 py-[18px]">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="m-0 mb-2 text-16 font-semibold">Transferências e retiradas registradas</h2>
              <Button size="sm" className="rounded-10" onClick={() => pending('Registrar movimento entre contas')}>
                Registrar movimento
              </Button>
            </div>
            {MOVIMENTOS_BANCO.map((m) => (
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

      <PayDialog bill={paying} onClose={() => setPaying(null)} />
      <SaldoDialog bankId={saldoBank} onClose={() => setSaldoBank(null)} />
      <DespesaForm open={form === 'despesa'} onClose={() => setForm(null)} />
      <ContaForm open={form === 'conta'} onClose={() => setForm(null)} />
    </Page>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <Card radius={14} className="flex flex-col px-4 py-3.5">
      <span className="text-13 text-support">{label}</span>
      <strong className="text-22 font-semibold">{value}</strong>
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

const CONTAS = [
  { value: 'Conta principal', label: 'Conta principal' },
  { value: 'Conta da maquininha', label: 'Conta da maquininha' },
  { value: 'Conta reserva', label: 'Conta reserva' },
];

/** "Marcar como paga" com valor, data e conta de saída. Desfazer pela mensagem rápida. */
export function PayDialog({ bill, onClose }: { bill: Bill | null; onClose: () => void }) {
  const toast = useToast();
  const [valor, setValor] = useState('');
  const [data, setData] = useState('28/11/2026');
  const [conta, setConta] = useState('Conta principal');
  const [error, setError] = useState('');
  const [lastId, setLastId] = useState<number | null>(null);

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
    await services.financeiro.marcarPaga(bill.id, conta, data.slice(0, 5), v);
    toast.show({ message: `${bill.fornecedor} marcada como paga. ${brl(v)} saiu da ${conta.toLowerCase()}.`, undo: () => void services.financeiro.desmarcarPaga(bill.id) });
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
        <MoneyField label="Valor pago" value={valor} onChange={(e) => setValor(e.target.value)} className="font-semibold" />
        <TextField label="Data do pagamento" value={data} onChange={(e) => setData(e.target.value)} inputMode="numeric" />
      </div>
      <SelectField label="Saiu de qual conta" value={conta} onChange={(e) => setConta(e.target.value)} options={CONTAS} error={error || undefined} />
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
