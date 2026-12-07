import { useCallback, useState } from 'react';
import { Button, DateField, ErrorState, LoadingRows, Modal, MoneyField, Segmented, SelectField, useToast } from '@/components/ui';
import { services } from '@/services';
import type { Bill, SituacaoSalario } from '@/domain/financeiro';
import { useResource } from '@/hooks/useResource';
import { brlCentavos, parseBRL } from '@/lib/format';
import { hojeDdMmAaaa, isValidDate } from '@/lib/date';
import { cx } from '@/lib/cx';
import { comSelo } from './comSelo';
import { useFinanceiro } from './useFinanceiro';

type Quanto = 'tudo' | 'parte' | 'nada';

const dia = (iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' }).format(new Date(iso));

/**
 * FUN-004: pagar o salário vendo o que o funcionário deve (adiantamentos e consumos). Desconta
 * tudo, parte ou nada; o que não for descontado continua devido para o próximo pagamento.
 */
export function PagarSalarioDialog({ bill, onClose }: { bill: Bill; onClose: () => void }) {
  const carregar = useCallback(() => services.financeiro.situacaoSalario(bill.id), [bill.id]);
  const res = useResource(carregar);
  return (
    <Modal open onClose={onClose} title={res.data ? `Pagar salário de ${res.data.funcionario}` : 'Pagar salário'} subtitle={res.data ? `${res.data.descricao}, vence em ${res.data.vencimento}` : undefined} width={520}>
      {res.status === 'loading' && <LoadingRows label="Carregando o que o funcionário deve" />}
      {res.status === 'error' && <ErrorState title="Não foi possível abrir o salário" onRetry={res.reload}>{res.error.message}</ErrorState>}
      {res.status === 'ready' && <Formulario bill={bill} s={res.data} onClose={onClose} />}
    </Modal>
  );
}

function Formulario({ bill, s, onClose }: { bill: Bill; s: SituacaoSalario; onClose: () => void }) {
  const toast = useToast();
  const { origens, banks } = useFinanceiro();
  // Não passa do que ele deve nem do salário.
  const maximo = Math.min(s.devido, s.restante);
  const [quanto, setQuanto] = useState<Quanto>(maximo > 0 ? 'tudo' : 'nada');
  const [parteTexto, setParteTexto] = useState('');
  const [data, setData] = useState(hojeDdMmAaaa);
  const [escolhida, setConta] = useState('');
  const conta = escolhida || origens[0]?.value || 'caixa';
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const parte = Math.round((parseBRL(parteTexto) ?? 0) * 100);
  const desconto = quanto === 'tudo' ? maximo : quanto === 'parte' ? parte : 0;
  const liquido = s.restante - desconto;
  const continuaDevendo = s.devido - desconto;
  const bloqueio =
    quanto === 'parte' && parte <= 0 ? 'Informe quanto descontar'
    : desconto > s.devido ? `Ele deve só ${brlCentavos(s.devido)}`
    : desconto > s.restante ? `O desconto passa do salário (${brlCentavos(s.restante)})`
    : !isValidDate(data) ? 'Use a data no formato dd/mm/aaaa'
    : null;

  const pagar = async () => {
    setEnviando(true);
    try {
      await services.financeiro.pagarSalario(bill.id, { desconto, origem: conta, data });
      const nome = s.funcionario.split(' ')[0];
      toast.show({
        message: desconto > 0 ? `Salário de ${nome} pago: ${brlCentavos(liquido)}, com ${brlCentavos(desconto)} descontados.` : `Salário de ${nome} pago: ${brlCentavos(liquido)}.`,
        undo: () => void services.financeiro.desfazerSalario(bill.id).catch((e: unknown) => toast.show({ message: e instanceof Error ? e.message : 'Não foi possível desfazer.' })),
      });
      onClose();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível pagar o salário.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="deve-t" className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <h3 id="deve-t" className="m-0 text-15 font-semibold">
            O que {s.funcionario.split(' ')[0]} deve
          </h3>
          <strong className={cx('tabular-nums', s.devido > 0 ? 'text-warn-ink' : 'text-body')}>{brlCentavos(s.devido)}</strong>
        </div>
        {s.debitos.length === 0 ? (
          <p className="m-0 text-14 text-support">Não deve nada: o salário sai inteiro.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {s.debitos.map((d) => (
              <li key={d.id} className="flex items-baseline justify-between gap-3 border-t border-line-3 py-2 text-14 first:border-t-0">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate">
                    {d.tipo === 'consumo' ? `Consumo${d.pedido ? `, pedido #${d.pedido}` : ''}` : `Adiantamento: ${d.motivo}`}
                  </span>
                  <span className="text-13 text-meta">
                    {dia(d.em)}
                    {d.emAberto < d.valor ? `, de ${brlCentavos(d.valor)} (parte já descontada)` : ''}
                  </span>
                </span>
                <span className="whitespace-nowrap tabular-nums">{brlCentavos(d.emAberto)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {s.devido > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-14 font-semibold">Descontar deste salário</span>
          <Segmented
            label="Quanto descontar"
            value={quanto}
            onChange={(q) => {
              setQuanto(q);
              setErro('');
            }}
            options={[
              { value: 'tudo', label: maximo < s.devido ? `O máximo (${brlCentavos(maximo)})` : 'Tudo' },
              { value: 'parte', label: 'Uma parte' },
              { value: 'nada', label: 'Nada' },
            ]}
          />
          {quanto === 'parte' && <MoneyField label="Valor do desconto" value={parteTexto} placeholder="0,00" onChange={(e) => setParteTexto(e.target.value)} />}
        </div>
      )}

      <div className="flex flex-col gap-1 rounded-12 bg-bg p-3 text-14">
        <Linha rotulo="Salário" valor={brlCentavos(s.restante)} />
        {desconto > 0 && <Linha rotulo="Descontado do que deve" valor={`−${brlCentavos(desconto)}`} />}
        <div className="flex items-baseline justify-between gap-2 border-t border-line-2 pt-1.5">
          <strong className="font-semibold">A pagar agora</strong>
          <strong className="font-display text-22 font-semibold tabular-nums">{brlCentavos(Math.max(0, liquido))}</strong>
        </div>
        {s.devido > 0 && continuaDevendo > 0 && desconto <= s.devido && <span className="text-13 text-support">Continua devendo {brlCentavos(continuaDevendo)}, para o próximo pagamento.</span>}
      </div>

      <div className={cx('grid gap-2.5', liquido > 0 && 'sm:grid-cols-2')}>
        <DateField label="Data do pagamento" value={data} onChange={(e) => setData(e.target.value)} />
        {liquido > 0 && <SelectField label="Saiu de qual conta" value={conta} onChange={(e) => setConta(e.target.value)} options={comSelo(origens, banks)} />}
      </div>

      {erro && (
        <p role="alert" className="m-0 text-14 font-medium text-bad-ink">
          {erro}
        </p>
      )}
      <div className="flex gap-2.5">
        <Button className="h-12 px-[18px]" onClick={onClose}>
          Cancelar
        </Button>
        <Button variant="primary" className="h-12 flex-1" disabled={!!bloqueio || enviando} onClick={() => void pagar()}>
          {bloqueio ?? (liquido > 0 ? `Pagar ${brlCentavos(liquido)}` : `Descontar ${brlCentavos(desconto)} e quitar`)}
        </Button>
      </div>
    </div>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-body">{rotulo}</span>
      <span className="tabular-nums">{valor}</span>
    </div>
  );
}
