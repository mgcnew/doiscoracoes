import { useState } from 'react';
import { Avatar, Button, Card, Chips, Modal, MoneyField, TextField, useToast } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { useUser } from '@/app/session';
import { aplicarDesconto, saldoPendente, totalPorTipo, type Employee, type StaffMove, type StaffMoveKind } from '@/domain/funcionarios';
import { EMPLOYEES } from '@/mocks/funcionarios';
import { brl, brlInput, parseBRL } from '@/lib/format';
import { cx } from '@/lib/cx';
import { FuncionarioForm } from '../cadastros/FuncionarioForm';

const TAG: Record<StaffMoveKind, { label: string; cls: string }> = {
  vale: { label: 'Vale', cls: 'bg-warn-bg text-warn-ink' },
  consumo: { label: 'Consumo', cls: 'bg-info-bg text-info-ink' },
  desconto: { label: 'Desconto', cls: 'bg-ok-bg text-ok-ink' },
};
type Mes = StaffMove['mes'];

/**
 * Funcionários: vales, consumos e acertos (artboard desktop 1440).
 * Estado local simulado: os registros somem ao recarregar.
 */
export function FuncionariosPage() {
  const user = useUser();
  const toast = useToast();
  const [people, setPeople] = useState<Employee[]>(EMPLOYEES);
  const [curId, setCurId] = useState('paulo');
  const [mes, setMes] = useState<Mes>('nov');
  const [ac, setAc] = useState(false);
  const [descS, setDescS] = useState('');
  const [entry, setEntry] = useState<'vale' | 'consumo' | null>(null);
  const [form, setForm] = useState(false);

  const p = people.find((x) => x.id === curId) ?? people[0];
  if (!p) return null;
  const saldo = saldoPendente(p.movs);
  const movsMes = p.movs.filter((m) => m.mes === mes);

  const addMove = (id: string, m: StaffMove) => setPeople((ps) => ps.map((x) => (x.id === id ? { ...x, movs: [...x.movs, m] } : x)));

  const confirmAc = () => {
    const { desconto } = aplicarDesconto(saldo, parseBRL(descS) ?? 0);
    if (desconto <= 0) return;
    addMove(p.id, { data: '28/11', mes: 'nov', kind: 'desconto', desc: `Desconto autorizado por ${user.name}`, valor: -desconto });
    setAc(false);
    toast.show({ message: `Desconto de ${brl(desconto)} registrado para ${p.nome.split(' ')[0]}.` });
  };

  const resto = aplicarDesconto(saldo, parseBRL(descS) ?? 0).resto;

  return (
    <Page className="xl:px-9 xl:pb-10">
      <PageHeader
        title="Funcionários"
        description="Vales, consumos cobrados e acertos. Refeições normais do turno não geram cobrança. Não substitui a folha de pagamento."
        actions={<Button onClick={() => setForm(true)}>Cadastrar funcionário</Button>}
      />
      <div className="flex flex-wrap items-start gap-5">
        <Card as="section" radius={18} aria-label="Lista de funcionários" className="w-full flex-[1_1_280px] p-2 md:max-w-[340px]">
          {people.map((x) => {
            const sd = saldoPendente(x.movs);
            const on = x.id === p.id;
            return (
              <button
                key={x.id}
                type="button"
                aria-pressed={on}
                onClick={() => setCurId(x.id)}
                className={cx('flex min-h-[60px] w-full items-center gap-3 rounded-12 border-0 px-2.5 py-2 text-left text-ink', on ? 'bg-wine-50' : 'bg-transparent hover:bg-hover')}
              >
                <Avatar initials={x.ini} tone="neutral" size={36} className="bg-chip" />
                <span className="flex flex-1 flex-col">
                  <span className="font-semibold">{x.nome}</span>
                  <span className="text-13 text-meta">{x.funcao}</span>
                </span>
                <span className={cx('text-13 font-bold whitespace-nowrap', sd > 0 ? 'text-warn-ink' : 'text-ok-ink')}>{sd > 0 ? brl(sd) : 'Em dia'}</span>
              </button>
            );
          })}
        </Card>
        <section className="flex min-w-0 flex-[3_1_560px] flex-col gap-4">
          <Card radius={18} className="flex flex-wrap items-start justify-between gap-4 p-5">
            <div className="flex flex-col">
              <h2 className="m-0 font-display text-24 font-semibold">{p.nome}</h2>
              <span className="text-14 text-support">
                {p.funcao}, desde {p.desde}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setEntry('vale')}>Registrar vale</Button>
              <Button onClick={() => setEntry('consumo')}>Registrar consumo</Button>
              <Button
                variant="primary"
                disabled={saldo <= 0}
                onClick={() => {
                  setDescS(brlInput(saldo));
                  setAc(true);
                }}
              >
                Fazer acerto
              </Button>
            </div>
          </Card>
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(160px, 100%), 1fr))' }}>
            <Stat label="Vales no mês" value={brl(totalPorTipo(p.movs, 'vale'))} />
            <Stat label="Consumos cobrados" value={brl(totalPorTipo(p.movs, 'consumo'))} />
            <Stat label="Já descontado" value={brl(Math.abs(totalPorTipo(p.movs, 'desconto')))} />
            <Stat label="Saldo pendente" value={brl(Math.max(0, saldo))} warn={saldo > 0} />
          </div>
          <Card radius={18} className="flex flex-col gap-1 px-4 py-[18px] md:px-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="m-0 text-16 font-semibold">Histórico</h3>
              <Chips
                label="Período"
                value={mes}
                onChange={setMes}
                options={[
                  { value: 'nov', label: 'Novembro' },
                  { value: 'out', label: 'Outubro' },
                  { value: 'set', label: 'Setembro' },
                ]}
              />
            </div>
            {movsMes.length === 0 && <p className="m-0 p-4 text-center text-14 text-meta">Nenhum vale ou consumo neste mês.</p>}
            {movsMes.map((m, i) => (
              <div key={i} className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-line-3 py-2.5">
                <span className="w-11 flex-none text-13 text-meta">{m.data}</span>
                <span className={cx('w-[72px] flex-none rounded-full px-2 py-0.5 text-center text-12 font-bold', TAG[m.kind].cls)}>{TAG[m.kind].label}</span>
                <span className="min-w-[160px] flex-1 text-14 text-body">{m.desc}</span>
                <strong className={cx('font-bold whitespace-nowrap', m.valor < 0 ? 'text-ok-ink' : 'text-ink')}>
                  {m.valor < 0 ? '− ' : ''}
                  {brl(Math.abs(m.valor))}
                </strong>
              </div>
            ))}
          </Card>
        </section>
      </div>

      <Modal
        open={ac}
        onClose={() => setAc(false)}
        title={`Acerto com ${p.nome}`}
        width={460}
        footer={
          <>
            <Button className="h-12 px-[18px]" onClick={() => setAc(false)}>
              Cancelar
            </Button>
            <Button variant="primary" className="h-12 px-5" onClick={confirmAc}>
              Registrar desconto de {brl(aplicarDesconto(saldo, parseBRL(descS) ?? 0).desconto)}
            </Button>
          </>
        }
      >
        <div className="flex justify-between rounded-12 bg-bg px-3.5 py-3">
          <span>Saldo pendente</span>
          <strong>{brl(saldo)}</strong>
        </div>
        <MoneyField label="Desconto autorizado neste pagamento" size="lg" value={descS} onChange={(e) => setDescS(e.target.value)} />
        <div className="flex justify-between text-14">
          <span className="text-body">Fica para o próximo período</span>
          <strong>{brl(resto)}</strong>
        </div>
        <p className="m-0 text-13 text-support">Registrado por {user.name}, com data e hora. O funcionário pode consultar o próprio histórico.</p>
      </Modal>

      <EntryDialog
        kind={entry}
        nome={p.nome}
        onClose={() => setEntry(null)}
        onSave={(valor, desc) => {
          if (!entry) return;
          addMove(p.id, { data: '28/11', mes: 'nov', kind: entry, desc, valor });
          toast.show({ message: `${entry === 'vale' ? 'Vale' : 'Consumo'} de ${brl(valor)} registrado para ${p.nome.split(' ')[0]}.` });
          setEntry(null);
        }}
      />
      <FuncionarioForm
        open={form}
        onClose={() => setForm(false)}
        onSave={(e) => {
          setPeople((ps) => [...ps, e]);
          setCurId(e.id);
        }}
      />
    </Page>
  );
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className={cx('flex flex-col gap-0.5 rounded-14 px-4 py-3.5', warn ? 'border border-warn-line bg-warn-surface' : 'border border-line bg-surface')}>
      <span className="text-13 text-support">{label}</span>
      <strong className="text-22 font-semibold">{value}</strong>
    </div>
  );
}

function EntryDialog({ kind, nome, onClose, onSave }: { kind: 'vale' | 'consumo' | null; nome: string; onClose: () => void; onSave: (valor: number, desc: string) => void }) {
  const [valor, setValor] = useState('');
  const [desc, setDesc] = useState('');
  const [error, setError] = useState('');
  if (!kind) return null;
  const save = () => {
    const v = parseBRL(valor);
    if (v === null || v <= 0) return setError('Informe o valor.');
    onSave(v, desc.trim() || (kind === 'vale' ? 'Vale em dinheiro' : 'Consumo para levar'));
    setValor('');
    setDesc('');
    setError('');
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={kind === 'vale' ? 'Registrar vale' : 'Registrar consumo'}
      subtitle={`${nome}. ${kind === 'vale' ? 'Dinheiro adiantado, descontado no acerto.' : 'Consumo cobrado; refeições do turno não entram.'}`}
      width={440}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={save}>
            Registrar
          </Button>
        </>
      }
    >
      <MoneyField label="Valor" value={valor} placeholder="0,00" onChange={(e) => setValor(e.target.value)} error={error || undefined} />
      <TextField label="Descrição" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={kind === 'vale' ? 'Ex.: vale em dinheiro' : 'Ex.: pizza M para levar'} />
    </Modal>
  );
}
