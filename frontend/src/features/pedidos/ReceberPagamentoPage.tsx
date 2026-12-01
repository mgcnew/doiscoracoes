import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Button, Card, EmptyState, Icon, IconButton, PayPicker, buttonClasses } from '@/components/ui';
import { Page } from '@/components/layout/Page';
import { useOrders } from '@/hooks/useOrders';
import { usePending } from '@/hooks/usePending';
import { services } from '@/services';
import { contaLinhas } from '@/domain/pedidos';
import { PAY_LABEL, dividir, faltaReceber, podeRegistrar, troco, type PayMethod, type Payment } from '@/domain/pagamento';
import { brl, brlInput, parseBRL } from '@/lib/format';
import { cx } from '@/lib/cx';

const METHODS: Array<{ value: PayMethod; label: string; icon: 'dinheiro' | 'pix' | 'cartao' }> = [
  { value: 'dinheiro', label: 'Dinheiro', icon: 'dinheiro' },
  { value: 'pix', label: 'Pix', icon: 'pix' },
  { value: 'credito', label: 'Crédito', icon: 'cartao' },
  { value: 'debito', label: 'Débito', icon: 'cartao' },
  { value: 'vale', label: 'Vale-refeição', icon: 'cartao' },
];

/** Pagamento inicial do design (#1049): R$ 80,00 já pagos no Pix. */
const INITIAL_PAYS: Record<number, Payment[]> = { 1049: [{ metodo: 'pix', valor: 80 }] };

export function ReceberPagamentoPage() {
  const { id } = useParams();
  const orders = useOrders();
  const order = orders.find((o) => String(o.id) === id);
  const pending = usePending();

  const [pays, setPays] = useState<Payment[]>(() => INITIAL_PAYS[Number(id)] ?? []);
  const [method, setMethod] = useState<PayMethod>('dinheiro');
  const [valText, setValText] = useState<string | null>(null);
  const [givenText, setGivenText] = useState<string | null>(null);
  const [parts, setParts] = useState(0);
  const [done, setDone] = useState<Payment[] | null>(null);

  if (!order) {
    return (
      <Page>
        <EmptyState icon="pedidos" title="Pedido não encontrado" action={<Link to="/pedidos" className={buttonClasses('primary')}>Ver pedidos</Link>}>
          Ele pode já ter sido pago ou encerrado.
        </EmptyState>
      </Page>
    );
  }

  const total = order.total;
  const label = order.onde;
  const rest = faltaReceber(total, pays);
  const val = valText !== null ? (parseBRL(valText) ?? 0) : rest;
  const given = givenText !== null ? (parseBRL(givenText) ?? 0) : 100;
  const change = troco(method, val, given);
  const check = podeRegistrar(total, pays, method, val, given);
  const over = !check.ok && check.reason === 'maior_que_falta';

  const register = () => {
    if (!check.ok) return;
    setPays([...pays, { metodo: method, valor: val, troco: change || undefined }]);
    setValText(null);
    setGivenText(null);
  };

  const finish = async () => {
    if (rest > 0) return;
    await services.pedidos.pay(order.id, pays);
    setDone(pays);
  };

  return (
    <Page className="xl:px-9">
      <header className="flex flex-col gap-1">
        <Link to="/pedidos" className="tap text-14 font-semibold no-underline">
          Pedidos
        </Link>
        <h1 className="m-0 font-display text-24 font-semibold md:text-30">Receber pagamento, {label}</h1>
      </header>

      {done ? (
        <Card radius={18} className="flex max-w-[620px] flex-col gap-3 p-7">
          <span aria-hidden className="flex size-[52px] items-center justify-center rounded-full bg-ok-bg text-ok-ink">
            <Icon name="ok" size={26} />
          </span>
          <h2 className="m-0 font-display text-26 font-semibold">{label} paga</h2>
          <p className="m-0 text-body">
            {done.map((p) => `${PAY_LABEL[p.metodo]} ${brl(p.valor)}`).join(', ')} entraram no caixa do turno de Rafael.
            {order.tipo === 'mesa' ? ` A ${label.toLowerCase()} está livre.` : ''}
          </p>
          <div className="flex flex-wrap gap-2.5">
            <Button className="h-12 px-[18px]" icon="imprimir" onClick={() => pending('Imprimir cupom')}>
              Imprimir cupom
            </Button>
            <Link to="/pedidos" className={buttonClasses('primary', 'md', false, 'h-12 px-[18px]')}>
              Voltar aos pedidos
            </Link>
          </div>
        </Card>
      ) : (
        <div className="flex flex-wrap items-start gap-5">
          <Card as="section" radius={18} aria-labelledby="ct-t" className="flex flex-[1_1_340px] flex-col gap-2.5 p-5 md:max-w-[420px]">
            <div className="flex items-baseline justify-between">
              <h2 id="ct-t" className="m-0 text-16 font-semibold">
                Conta do pedido #{order.id}
              </h2>
              <span className="text-13 text-meta">{order.quem}</span>
            </div>
            {contaLinhas(order).map((l, i) => (
              <div key={i} className="flex justify-between gap-2 border-t border-line-3 py-1.5 text-14">
                <span>{l.descricao}</span>
                <span className="whitespace-nowrap">{brl(l.valor)}</span>
              </div>
            ))}
            <div className="flex items-baseline justify-between border-t border-line-2 pt-2.5">
              <strong className="font-semibold">Total</strong>
              <strong className="font-display text-30 font-semibold">{brl(total)}</strong>
            </div>
            <div className="flex flex-col gap-1.5 rounded-12 bg-bg p-3">
              <span className="text-14 font-semibold" id="split-l">
                Dividir em partes iguais
              </span>
              <div role="group" aria-labelledby="split-l" className="flex gap-1.5">
                {[0, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={n === parts}
                    onClick={() => {
                      setParts(n);
                      setValText(n ? brlInput(dividir(total, n)[0] ?? total) : null);
                    }}
                    className={cx(
                      'h-10 flex-1 rounded-10 bg-surface text-14',
                      n === parts ? 'border-2 border-wine font-bold text-wine' : 'border border-line font-medium text-ink',
                    )}
                  >
                    {n ? `${n} pessoas` : 'Não'}
                  </button>
                ))}
              </div>
              {parts > 0 && (
                <span className="text-14 text-body">
                  {parts} partes de {brl(dividir(total, parts)[0] ?? 0)} cada. A última parte ajusta os centavos.
                </span>
              )}
            </div>
          </Card>

          <Card as="section" radius={18} aria-labelledby="pg-t" className="flex min-w-0 flex-[2_1_480px] flex-col gap-4 p-[22px]">
            <div className="flex flex-wrap items-baseline justify-between gap-2.5">
              <h2 id="pg-t" className="m-0 text-16 font-semibold">
                Forma de pagamento
              </h2>
              <span className={cx('rounded-full px-3 py-1 text-15 font-bold', rest > 0 ? 'bg-warn-bg text-warn-ink' : 'bg-ok-bg text-ok-ink')}>
                {rest > 0 ? `Falta receber ${brl(rest)}` : 'Conta quitada'}
              </span>
            </div>
            <div className="[&_[role=radiogroup]]:grid-cols-[repeat(auto-fit,minmax(min(120px,100%),1fr))]">
              <PayPicker label="Forma de pagamento" options={METHODS} value={method} onChange={setMethod} height={72} />
            </div>
            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))' }}>
              <MoneyInput label="Valor nesta forma" value={valText ?? brlInput(rest)} onChange={setValText} strong />
              {method === 'dinheiro' && <MoneyInput label="Cliente entregou" value={givenText ?? '100,00'} onChange={setGivenText} />}
            </div>
            {method === 'dinheiro' && change > 0 && (
              <div className="flex items-center justify-between rounded-14 bg-info-bg px-4 py-3.5 text-info-ink">
                <strong className="font-semibold">Troco a devolver</strong>
                <strong className="font-display text-26 font-semibold">{brl(change)}</strong>
              </div>
            )}
            {!check.ok && check.reason === 'entregue_insuficiente' && (
              <span className="flex items-center gap-1.5 text-13 font-medium text-bad-ink">
                <Icon name="infoAlerta" size={14} />O valor entregue é menor que o valor nesta forma.
              </span>
            )}
            <button
              type="button"
              disabled={!check.ok}
              onClick={register}
              className={cx(
                'h-[52px] rounded-14 text-16 font-semibold',
                !check.ok ? 'border-0 bg-[#EDE8E5] text-icon' : 'border-[1.5px] border-wine bg-surface text-wine hover:bg-wine-50',
              )}
            >
              {over ? 'Valor maior que o que falta' : `Registrar ${brl(val)} em ${PAY_LABEL[method].toLowerCase()}`}
            </button>
            {pays.length > 0 && (
              <div className="flex flex-col border-t border-line-2 pt-1.5">
                <span className="py-1.5 text-13 font-semibold text-meta">Pagamentos registrados</span>
                {pays.map((p, i) => (
                  <div key={i} className="flex items-center gap-2.5 border-t border-line-3 py-2">
                    <span className="flex-1 font-semibold">{PAY_LABEL[p.metodo]}</span>
                    {p.troco ? <span className="text-13 text-support">troco {brl(p.troco)}</span> : null}
                    <strong className="font-bold">{brl(p.valor)}</strong>
                    <IconButton
                      icon="fechar"
                      iconSize={16}
                      size={40}
                      className="rounded-10 text-body"
                      label={`Remover ${PAY_LABEL[p.metodo]} ${brl(p.valor)}`}
                      onClick={() => {
                        setPays(pays.filter((_, j) => j !== i));
                        setValText(null);
                      }}
                    />
                  </div>
                ))}
              </div>
            )}
            <Button variant="primary" size="lg" disabled={rest > 0} onClick={() => void finish()}>
              Concluir pagamento {order.tipo === 'mesa' ? `da ${label}` : `do pedido #${order.id}`}
            </Button>
          </Card>
        </div>
      )}
    </Page>
  );
}

function MoneyInput({ label, value, onChange, strong }: { label: string; value: string; onChange: (v: string) => void; strong?: boolean }) {
  return (
    <label className="flex flex-col gap-1.5 text-14 font-semibold">
      {label}
      <span className={cx('flex h-14 items-center gap-2 rounded-14 px-3.5 focus-within:border-ink', strong ? 'border-2 border-ink' : 'border-[1.5px] border-field')}>
        <span className="text-18 font-normal text-support">R$</span>
        <input
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full min-w-0 border-0 bg-transparent p-0 text-24 font-bold text-ink outline-none"
        />
      </span>
    </label>
  );
}
