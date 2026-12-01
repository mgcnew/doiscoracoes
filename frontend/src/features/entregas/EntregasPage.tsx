import { useState } from 'react';
import { Button, Card, Dot, Modal, Radio, SummaryRow, useToast } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { usePending } from '@/hooks/usePending';
import { services } from '@/services';
import { RIDERS } from '@/mocks/entregas';
import {
  FORMA_LABEL,
  TAXA_ENTREGA,
  dinheiroDoCliente,
  dinheiroPendente,
  entregasDoDia,
  naRua,
  situacaoAcerto,
  taxasDoDia,
  totalEntrega,
  type SettleState,
} from '@/domain/entregas';
import { brl } from '@/lib/format';
import { cx } from '@/lib/cx';
import { useEntregas } from './useEntregas';

const SETTLE: Record<SettleState, { label: string; cls: string }> = {
  acertado: { label: 'Acertado', cls: 'bg-ok-bg text-ok-ink' },
  aguardando_devolucao: { label: 'Aguardando devolução', cls: 'bg-warn-bg text-warn-ink' },
  entregas_abertas: { label: 'Com entregas abertas', cls: 'bg-warn-bg text-warn-ink' },
  pronto: { label: 'Pronto para acerto', cls: 'bg-info-bg text-info-ink' },
};

/** Entregas e acertos (artboard desktop 1440), responsivo até o celular. */
export function EntregasPage() {
  const { deliveries, acertados } = useEntregas();
  const toast = useToast();
  const pending = usePending();
  const [pick, setPick] = useState('diego');
  const [ret, setRet] = useState<string | null>(null);
  const [acerto, setAcerto] = useState<string | null>(null);
  const [payWay, setPayWay] = useState<'caixa' | 'pix'>('caixa');

  const active = RIDERS.filter((r) => !r.folga);
  const ready = deliveries.filter((d) => d.status === 'pronto');
  const totalPend = RIDERS.reduce((t, r) => t + dinheiroPendente(r.id, deliveries), 0);
  const totalFees = active.filter((r) => !acertados[r.id]).reduce((t, r) => t + taxasDoDia(r, deliveries), 0);
  const pickName = RIDERS.find((r) => r.id === pick)?.nome ?? '';

  const retRider = RIDERS.find((r) => r.id === ret);
  const retBack = deliveries.filter((d) => d.rider === ret && d.status === 'entregue' && d.forma === 'dinheiro');
  const retTotal = retBack.reduce((t, d) => t + dinheiroDoCliente(d), 0);
  const acRider = RIDERS.find((r) => r.id === acerto);

  return (
    <Page className="xl:px-9 xl:pb-10">
      <PageHeader
        title="Entregas"
        description="O motoboy devolve ao caixa todo o dinheiro que recebeu do cliente. A taxa dele fica guardada e é paga só no acerto."
        actions={
          <button type="button" onClick={() => pending('Histórico de entregas e pagamentos')} className="border-0 bg-transparent p-0 text-14 font-semibold text-wine">
            Histórico de entregas e pagamentos
          </button>
        }
      />
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(160px, 100%), 1fr))' }}>
        {[
          ['Prontos para sair', String(ready.length)],
          ['Na rua agora', String(deliveries.filter((d) => d.status === 'rua').length)],
          ['Dinheiro a devolver ao caixa', brl(totalPend)],
          ['Taxas a acertar hoje', brl(totalFees)],
        ].map(([l, v]) => (
          <Card key={l} radius={14} className="flex flex-col gap-0.5 px-4 py-3.5">
            <span className="text-13 text-support">{l}</span>
            <strong className="text-22 font-semibold">{v}</strong>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <Card as="section" radius={18} aria-labelledby="pr-t" className="flex w-full flex-[1_1_320px] flex-col gap-3 p-5">
          <h2 id="pr-t" className="m-0 flex items-center gap-2 text-16 font-semibold">
            <Dot tone="success" className="size-[9px]" />
            Prontos para sair
          </h2>
          {ready.length === 0 && (
            <p className="m-0 rounded-12 border-[1.5px] border-dashed border-field p-4 text-center text-14 text-meta">Nenhum pedido esperando motoboy.</p>
          )}
          {ready.map((d) => (
            <div key={d.id} className="flex flex-col gap-3 rounded-14 border border-line-2 p-3.5">
              <div className="flex justify-between gap-2">
                <strong className="font-bold">#{d.id}</strong>
                <strong className="font-bold">{brl(totalEntrega(d))}</strong>
              </div>
              <span className="flex flex-col text-14">
                <span className="font-semibold">{d.cliente}</span>
                <span className="text-support">{d.endereco}</span>
                <span className="text-support">
                  {FORMA_LABEL[d.forma]}, {brl(totalEntrega(d))}
                </span>
              </span>
              <div role="radiogroup" aria-label="Motoboy" className="flex flex-col gap-1.5">
                <span className="text-13 font-semibold text-body">Quem leva</span>
                {RIDERS.map((r) => (
                  <Radio
                    key={r.id}
                    name={`rider-${d.id}`}
                    checked={pick === r.id}
                    onChange={() => !r.folga && setPick(r.id)}
                    className={cx(
                      'rounded-12 px-3 text-15',
                      r.folga ? 'pointer-events-none border border-dashed border-field bg-bg text-meta' : pick === r.id ? 'border-2 border-wine bg-surface' : 'border border-line bg-surface',
                    )}
                  >
                    <span className="flex-1">{r.nome}</span>
                    <span className="text-13 text-support">{r.folga ? 'Folga hoje' : `${naRua(r.id, deliveries)} na rua`}</span>
                  </Radio>
                ))}
              </div>
              <Button
                variant="primary"
                className="h-12"
                onClick={async () => {
                  await services.entregas.enviar(d.id, pick);
                  toast.show({ message: `Pedido #${d.id} saiu com ${pickName}.` });
                }}
              >
                Enviar com {pickName}
              </Button>
            </div>
          ))}
        </Card>

        <section aria-labelledby="rua-t" className="flex min-w-0 flex-[2_1_560px] flex-col gap-3">
          <h2 id="rua-t" className="m-0 flex items-center gap-2 text-16 font-semibold">
            <Dot tone="neutral" className="size-[9px]" />
            Na rua e voltando
          </h2>
          <div className="grid items-start gap-3.5" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))' }}>
            {active.map((r) => {
              const mine = deliveries.filter((d) => d.rider === r.id && (d.status === 'rua' || d.status === 'entregue'));
              const back = mine.filter((d) => d.status === 'entregue' && d.forma === 'dinheiro');
              const allBack = mine.length > 0 && mine.every((d) => d.status === 'entregue');
              const cash = back.reduce((t, d) => t + dinheiroDoCliente(d), 0);
              const road = naRua(r.id, deliveries);
              return (
                <div key={r.id} className="flex flex-col gap-2.5 rounded-18 bg-band p-3.5">
                  <div className="flex items-center gap-2.5 px-0.5">
                    <span aria-hidden className="flex size-9 items-center justify-center rounded-full bg-surface text-13 font-bold">
                      {r.ini}
                    </span>
                    <span className="flex flex-1 flex-col">
                      <strong className="font-semibold">{r.nome}</strong>
                      <span className="text-13 text-body">
                        {mine.length === 0 ? 'Disponível no restaurante' : allBack ? 'Voltou ao restaurante' : `${road} ${road === 1 ? 'entrega na rua' : 'entregas na rua'}`}
                      </span>
                    </span>
                  </div>
                  {mine.length === 0 && <p className="m-0 rounded-12 bg-surface p-3 text-center text-14 text-support">Sem entregas em andamento.</p>}
                  {mine.map((d) => (
                    <div key={d.id} className="flex flex-col gap-2 rounded-14 bg-surface px-3.5 py-3">
                      <div className="flex justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <strong className="font-bold">#{d.id}</strong>
                          <span className={cx('rounded-full px-2 py-0.5 text-12 font-bold', d.status === 'rua' ? 'bg-chip text-body' : 'bg-ok-bg text-ok-ink')}>
                            {d.status === 'rua' ? 'Na rua' : 'Entregue'}
                          </span>
                        </span>
                        <span className="text-13 text-meta">{d.hora}</span>
                      </div>
                      <span className="text-14">
                        <span className="font-semibold">{d.cliente}</span> <span className="text-support">{d.endereco}</span>
                      </span>
                      <div className="flex flex-col gap-[3px] rounded-10 bg-bg px-3 py-2.5 text-13">
                        <div className="flex justify-between gap-2">
                          <span className="text-body">Produtos + taxa</span>
                          <span className="text-right">
                            {brl(d.produtos)} + {brl(TAXA_ENTREGA)} = {brl(totalEntrega(d))}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-body">{d.forma === 'dinheiro' ? 'Devolve ao caixa' : d.forma === 'cartao' ? 'Recebe no cartão' : 'Já pago no Pix'}</span>
                          <strong className="font-bold">{d.forma === 'dinheiro' ? brl(totalEntrega(d)) : 'R$ 0,00 em dinheiro'}</strong>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-body">Taxa guardada para o acerto</span>
                          <span>{brl(TAXA_ENTREGA)}</span>
                        </div>
                      </div>
                      {d.status === 'rua' && (
                        <Button
                          onClick={async () => {
                            await services.entregas.marcarEntregue(d.id);
                            toast.show({ message: `Pedido #${d.id} entregue.` });
                          }}
                        >
                          Marcar como entregue
                        </Button>
                      )}
                    </div>
                  ))}
                  {allBack && cash > 0 && (
                    <div className="flex flex-col gap-2.5 rounded-14 border border-warn-line bg-warn-surface p-3.5">
                      <span className="text-14 text-body">
                        <strong className="text-ink">{r.nome}</strong> voltou com <strong className="text-ink">{brl(cash)}</strong> em dinheiro de {back.length}{' '}
                        {back.length === 1 ? 'entrega' : 'entregas'}.
                      </span>
                      <Button variant="primary" className="h-12" onClick={() => setRet(r.id)}>
                        Receber {brl(cash)} no caixa
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <Card as="section" radius={18} aria-labelledby="ac-t" className="flex flex-col gap-2 px-4 py-5 md:px-[22px]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="ac-t" className="m-0 text-16 font-semibold">
            Acerto do dia com os motoboys
          </h2>
          <span className="text-13 text-support">O acerto só libera quando todo o dinheiro das entregas já voltou ao caixa.</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-14">
            <thead>
              <tr>
                {['Motoboy', 'Entregas hoje', 'Taxas acumuladas', 'Dinheiro ainda com ele', 'Situação'].map((h, i) => (
                  <th key={h} scope="col" className={cx('border-b border-line-2 px-2 py-2.5 text-13 font-semibold text-meta', i > 0 && i < 4 ? 'text-right' : 'text-left')}>
                    {h}
                  </th>
                ))}
                <th scope="col" className="relative border-b border-line-2 px-2 py-2.5">
                  <span className="sr-only">Ação</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {active.map((r) => {
                const st = situacaoAcerto(r, deliveries, !!acertados[r.id]);
                const pend = dinheiroPendente(r.id, deliveries);
                return (
                  <tr key={r.id}>
                    <td className="border-b border-line-3 px-2 py-3 font-semibold">{r.nome}</td>
                    <td className="border-b border-line-3 px-2 py-3 text-right">{entregasDoDia(r, deliveries)}</td>
                    <td className="border-b border-line-3 px-2 py-3 text-right font-bold">{brl(taxasDoDia(r, deliveries))}</td>
                    <td className="border-b border-line-3 px-2 py-3 text-right">{pend ? brl(pend) : '—'}</td>
                    <td className="border-b border-line-3 px-2 py-3">
                      <span className={cx('inline-flex rounded-full px-2.5 py-[3px] text-13 font-semibold', SETTLE[st].cls)}>{SETTLE[st].label}</span>
                    </td>
                    <td className="border-b border-line-3 p-2 text-right">
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={st !== 'pronto'}
                        onClick={() => {
                          setPayWay('caixa');
                          setAcerto(r.id);
                        }}
                      >
                        Fazer acerto
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={!!retRider}
        onClose={() => setRet(null)}
        title={`Receber dinheiro de ${retRider?.nome ?? ''}`}
        width={460}
        footer={
          <>
            <Button className="h-12 px-[18px]" onClick={() => setRet(null)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              className="h-12 px-5"
              onClick={async () => {
                if (!ret) return;
                const total = await services.entregas.receberDinheiro(ret);
                toast.show({ message: `${brl(total)} de ${retRider?.nome ?? ''} entraram no caixa do turno.` });
                setRet(null);
              }}
            >
              Recebi {brl(retTotal)}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-1.5 text-14">
          {retBack.map((d) => (
            <SummaryRow key={d.id} label={`Pedido #${d.id}, ${d.cliente}`} value={<span className="font-normal">{brl(dinheiroDoCliente(d))}</span>} />
          ))}
          <SummaryRow strong className="border-t border-line-2 pt-2 [&>strong]:text-18" label="Valor integral a receber" value={brl(retTotal)} />
        </div>
        <p className="m-0 rounded-12 bg-bg px-3.5 py-3 text-14 text-body">
          Conte o dinheiro na frente do motoboy. O valor entra no seu caixa do turno. As taxas dele ({brl(retBack.length * TAXA_ENTREGA)}) não saem agora: ficam para o acerto.
        </p>
      </Modal>

      <Modal
        open={!!acRider}
        onClose={() => setAcerto(null)}
        title={`Acerto com ${acRider?.nome ?? ''}`}
        width={460}
        footer={
          <>
            <Button className="h-12 px-[18px]" onClick={() => setAcerto(null)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              className="h-12 px-5"
              onClick={async () => {
                if (!acRider) return;
                const v = taxasDoDia(acRider, deliveries);
                await services.entregas.acertar(acRider.id, payWay, v);
                toast.show({ message: `Acerto de ${brl(v)} com ${acRider.nome} registrado.` });
                setAcerto(null);
              }}
            >
              Registrar acerto de {brl(acRider ? taxasDoDia(acRider, deliveries) : 0)}
            </Button>
          </>
        }
      >
        {acRider && (
          <>
            <p className="m-0 text-body">
              {entregasDoDia(acRider, deliveries)} entregas hoje, {brl(TAXA_ENTREGA)} por entrega.
            </p>
            <div className="flex items-baseline justify-between rounded-14 bg-bg px-4 py-3.5">
              <span className="font-semibold">Valor a pagar</span>
              <span className="font-display text-28 font-semibold">{brl(taxasDoDia(acRider, deliveries))}</span>
            </div>
            <div role="radiogroup" aria-label="Como vai pagar" className="flex flex-col gap-1.5">
              <span className="text-14 font-semibold">Como vai pagar</span>
              {(
                [
                  ['caixa', 'Dinheiro do caixa', 'Sai da gaveta do turno de Rafael'],
                  ['pix', 'Pix', 'Pago pela conta do restaurante'],
                ] as const
              ).map(([v, l, h]) => (
                <Radio key={v} name="payway" checked={payWay === v} onChange={() => setPayWay(v)} className={cx('min-h-14 rounded-12 px-3 py-2', payWay === v ? 'border-2 border-wine' : 'border border-line')}>
                  <span className="flex flex-col">
                    <span className="font-semibold">{l}</span>
                    <span className="text-13 text-support">{h}</span>
                  </span>
                </Radio>
              ))}
            </div>
            <p className="m-0 text-13 text-support">O pagamento é registrado uma única vez e fica no histórico de {acRider.nome}.</p>
          </>
        )}
      </Modal>
    </Page>
  );
}
