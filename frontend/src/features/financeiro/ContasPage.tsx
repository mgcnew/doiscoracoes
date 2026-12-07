import { useState } from 'react';
import { Button, Card, Icon, Modal, SelectField, useToast } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { services } from '@/services';
import { gruposCelular, isPaid, soma, type Bill } from '@/domain/financeiro';
import { brl } from '@/lib/format';
import { cx } from '@/lib/cx';
import { hojeDdMmAaaa } from '@/lib/date';
import { useBillActions } from './useBillActions';
import { PagarSalarioDialog } from './PagarSalario';
import { useUser } from '@/app/session';
import { useFinanceiro } from './useFinanceiro';
import { comSelo } from '@/features/financeiro/comSelo';
import { useCarregando } from '@/hooks/useLive';
import { EsqueletoPagina } from '@/components/ui/Esqueleto';

/** Contas a pagar no celular (artboard 390): até 7 dias, agrupadas por data. */
/** Até a primeira carga chegar, o esqueleto da tela (e não "nada cadastrado"). */
export function ContasPage() {
  const carregando = useCarregando(services.financeiro);
  return carregando ? <EsqueletoPagina formato="tabela" titulo="Contas a pagar" /> : <ContasPageConteudo />;
}

function ContasPageConteudo() {
  const { bills, origens, banks } = useFinanceiro();
  const toast = useToast();
  const { copy } = useBillActions();
  const [cur, setCur] = useState<Bill | null>(null);
  const [salario, setSalario] = useState<Bill | null>(null);
  const user = useUser();
  const [escolhida, setConta] = useState('');
  const conta = escolhida || origens[0]?.value || 'caixa';

  const list = bills.filter((b) => b.d <= 7);
  const groups = gruposCelular(list);
  const open = (b: Bill) => !isPaid(b);

  const pay = async () => {
    if (!cur) return;
    const b = cur;
    try {
      await services.financeiro.marcarPaga(b.id, conta, hojeDdMmAaaa(), b.valor);
      setCur(null);
      toast.show({ message: `${b.fornecedor} marcada como paga.`, undo: () => void services.financeiro.desmarcarPaga(b.id) });
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível marcar como paga.' });
    }
  };

  return (
    <Page className="max-w-[720px]">
      <PageHeader title="Contas a pagar" backTo="/inicio" backLabel="Voltar ao início" />
      <div className="grid grid-cols-2 gap-2">
        <Card radius={14} className="flex flex-col border-bad-line px-3.5 py-3">
          <span className="text-13 font-semibold text-bad-ink">Vencido</span>
          <strong className="text-20 font-semibold">{brl(soma(list.filter((b) => b.d < 0 && open(b))))}</strong>
        </Card>
        <Card radius={14} className="flex flex-col px-3.5 py-3">
          <span className="text-13 text-support">Próximos 7 dias</span>
          <strong className="text-20 font-semibold">{brl(soma(list.filter((b) => b.d >= 0 && open(b))))}</strong>
        </Card>
      </div>
      {groups.map((g) => (
        <section key={g.id} className="flex flex-col gap-1.5">
          <h2 className={cx('m-0 mx-1 mt-1.5 flex justify-between text-14 font-semibold', g.danger ? 'text-bad-ink' : 'text-ink')}>
            <span>{g.title}</span>
            <span>{brl(soma(g.rows.filter(open)))}</span>
          </h2>
          <Card className="px-3.5">
            {g.rows.length === 0 && <p className="m-0 py-4 text-center text-14 text-meta">Nada para pagar.</p>}
            {g.rows.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setCur(b)}
                className="flex min-h-[60px] w-full items-center gap-2.5 border-0 border-b border-line-3 bg-transparent py-2 text-left text-ink last:border-b-0"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold">{b.fornecedor}</span>
                  <span className="text-13 text-support">{b.descricao}</span>
                </span>
                <span className="flex flex-col items-end">
                  <strong className="font-bold">{brl(b.valor)}</strong>
                  {isPaid(b) && <span className="text-12 font-bold text-ok-ink">Paga</span>}
                </span>
                <Icon name="chevronDireita" size={18} className="text-icon" />
              </button>
            ))}
          </Card>
        </section>
      ))}

      {salario && <PagarSalarioDialog bill={salario} onClose={() => setSalario(null)} />}
      <Modal open={!!cur} onClose={() => setCur(null)} variant="sheet" title={cur?.fornecedor ?? ''} subtitle={cur ? `${cur.descricao}, vence ${cur.data}` : ''} hideClose>
        {cur && (
          <>
            <strong className="font-display text-32 font-semibold">{brl(cur.valor)}</strong>
            {cur.boleto && (
              <Button className="h-[52px] rounded-14" icon="copiar" onClick={() => void copy(cur)}>
                Copiar código do boleto
              </Button>
            )}
            {isPaid(cur) ? (
              <p className="m-0 rounded-12 bg-ok-bg px-3.5 py-3 font-semibold text-ok-ink">Paga em {cur.pagaEm}, {cur.conta?.toLowerCase()}.</p>
            ) : cur.funcionarioId && user.profile === 'proprietario' ? (
              // FUN-004: salário se paga vendo o que o funcionário deve.
              <Button
                variant="primary"
                size="lg"
                onClick={() => {
                  setSalario(cur);
                  setCur(null);
                }}
              >
                Pagar salário
              </Button>
            ) : (
              <>
                <SelectField
                  label="Pago pela conta"
                  value={conta}
                  onChange={(e) => setConta(e.target.value)}
                  options={comSelo(origens, banks)}
                />
                <Button variant="primary" size="lg" onClick={() => void pay()}>
                  Marcar como paga
                </Button>
              </>
            )}
            <button type="button" onClick={() => setCur(null)} className="h-11 border-0 bg-transparent font-semibold text-body">
              Fechar
            </button>
          </>
        )}
      </Modal>
    </Page>
  );
}
