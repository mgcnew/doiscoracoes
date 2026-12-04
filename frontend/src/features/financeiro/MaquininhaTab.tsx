import { useCallback, useEffect, useState } from 'react';
import { Button, Card, Checkbox, DateField, LoadingRows, Modal, MoneyField, SelectField, StatusPill, TextField, useToast } from '@/components/ui';
import { useUser } from '@/app/session';
import { services } from '@/services';
import type { Maquininha, RecebivelMaquininha } from '@/services/contracts/financeiro';
import { brl, brlInput, parseBRL } from '@/lib/format';
import { hojeDdMmAaaa, isValidDate } from '@/lib/date';
import { comSelo } from './comSelo';
import { useFinanceiro } from './useFinanceiro';

const MEIO: Record<RecebivelMaquininha['meio'], string> = { credito: 'Crédito', debito: 'Débito', vale: 'Vale-refeição', pix: 'Pix na maquininha' };
const soma = (l: RecebivelMaquininha[], k: 'valor' | 'esperado') => Math.round(l.reduce((t, r) => t + r[k] * 100, 0)) / 100;

/**
 * Vendas passadas na maquininha esperando o repasse da operadora (FIN-015). Ao conciliar, elas
 * saem da conta da maquininha e o creditado entra na conta escolhida; a diferença é taxa (FIN-066).
 */
export function MaquininhaTab() {
  const toast = useToast();
  const user = useUser();
  const [dados, setDados] = useState<Maquininha | null>(null);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [conciliando, setConciliando] = useState(false);
  const [taxas, setTaxas] = useState(false);
  const carregar = useCallback(() => {
    services.financeiro
      .maquininha()
      .then(setDados)
      .catch((e: unknown) => toast.show({ message: e instanceof Error ? e.message : 'Não foi possível carregar a maquininha.' }));
  }, [toast]);
  useEffect(carregar, [carregar]);

  if (!dados) return <LoadingRows rows={3} label="Carregando a maquininha" />;
  const escolhidos = dados.recebiveis.filter((r) => marcados.includes(r.id));
  const atrasados = dados.recebiveis.filter((r) => r.atrasado);

  return (
    <div role="tabpanel" className="flex flex-col gap-4">
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))' }}>
        <Resumo label="A receber da operadora" value={brl(soma(dados.recebiveis, 'esperado'))} />
        <Resumo label="Vendas esperando repasse" value={String(dados.recebiveis.length)} />
        <Resumo label="Repasses atrasados" value={String(atrasados.length)} alerta={atrasados.length > 0} />
      </div>
      <Card as="section" className="flex flex-col gap-1 px-5 py-[18px]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="m-0 mb-1 text-16 font-semibold">Vendas esperando o repasse</h2>
          <span className="flex flex-wrap gap-2">
            {user.profile === 'proprietario' && (
              <Button size="sm" className="rounded-10" onClick={() => setTaxas(true)}>
                Taxas e prazos
              </Button>
            )}
            <Button size="sm" variant="primary" className="rounded-10" disabled={!escolhidos.length} onClick={() => setConciliando(true)}>
              Conciliar {escolhidos.length ? `${escolhidos.length} · ${brl(soma(escolhidos, 'valor'))}` : ''}
            </Button>
          </span>
        </div>
        <p className="m-0 text-13 text-support">Marque as vendas que vieram no depósito da operadora e informe quanto caiu na conta.</p>
        {dados.recebiveis.length === 0 && <p className="m-0 py-4 text-center text-14 text-meta">Nenhuma venda esperando repasse.</p>}
        {dados.recebiveis.map((r) => (
          <div key={r.id} className="flex items-center gap-3 border-t border-line-3 py-2.5">
            <Checkbox checked={marcados.includes(r.id)} onChange={(on) => setMarcados(on ? [...marcados, r.id] : marcados.filter((x) => x !== r.id))}>
              <span className="flex flex-col">
                <span className="font-semibold">
                  {MEIO[r.meio]}
                  {r.bandeira ? ` ${r.bandeira}` : ''}, {r.origem}
                </span>
                <span className="text-13 text-meta">
                  {r.quando}
                  {r.previsto ? `, previsto ${r.previsto}` : ''}
                </span>
              </span>
            </Checkbox>
            <span className="ml-auto flex flex-col items-end">
              <strong className="font-bold whitespace-nowrap">{brl(r.valor)}</strong>
              {r.esperado !== r.valor && <span className="text-13 text-meta">espera {brl(r.esperado)}</span>}
            </span>
            {r.atrasado && <StatusPill tone="danger">Atrasado</StatusPill>}
          </div>
        ))}
      </Card>
      {dados.conciliacoes.length > 0 && (
        <Card as="section" className="flex flex-col gap-1 px-5 py-[18px]">
          <h2 className="m-0 mb-1 text-16 font-semibold">Repasses conciliados</h2>
          {dados.conciliacoes.map((c) => (
            <div key={c.id} className="flex justify-between gap-3 border-t border-line-3 py-2.5">
              <span className="flex flex-col">
                <span className="font-semibold">
                  {c.creditadoEm}, {c.conta}
                </span>
                <span className="text-13 text-meta">
                  {c.referencia ? `${c.referencia}, ` : ''}por {c.autor}
                  {c.taxa ? `, taxa da operadora ${brl(c.taxa)}` : ''}
                </span>
              </span>
              <strong className="font-bold whitespace-nowrap">{brl(c.creditado)}</strong>
            </div>
          ))}
        </Card>
      )}
      {conciliando && (
        <ConciliarDialog
          itens={escolhidos}
          onClose={() => setConciliando(false)}
          onDone={() => {
            setConciliando(false);
            setMarcados([]);
            carregar();
          }}
        />
      )}
      {taxas && (
        <TaxasDialog
          atuais={dados.taxas}
          onClose={() => setTaxas(false)}
          onDone={() => {
            setTaxas(false);
            carregar();
          }}
        />
      )}
    </div>
  );
}

function Resumo({ label, value, alerta }: { label: string; value: string; alerta?: boolean }) {
  return (
    <Card radius={14} className={alerta ? 'flex flex-col border-bad-line px-4 py-3.5' : 'flex flex-col px-4 py-3.5'}>
      <span className={alerta ? 'text-13 font-semibold text-bad-ink' : 'text-13 text-support'}>{label}</span>
      <strong className="text-22 font-semibold">{value}</strong>
    </Card>
  );
}

function ConciliarDialog({ itens, onClose, onDone }: { itens: RecebivelMaquininha[]; onClose: () => void; onDone: () => void }) {
  const { banks } = useFinanceiro();
  const toast = useToast();
  const bruto = soma(itens, 'valor');
  const [creditado, setCreditado] = useState(brlInput(soma(itens, 'esperado')));
  const [data, setData] = useState(hojeDdMmAaaa);
  const [conta, setConta] = useState(banks[0]?.id ?? '');
  const [ref, setRef] = useState('');
  const [error, setError] = useState('');
  const v = parseBRL(creditado);
  const taxa = v === null ? 0 : Math.round((bruto - v) * 100) / 100;
  const confirm = async () => {
    if (v === null || v < 0) return setError('Informe quanto caiu na conta.');
    if (v > bruto) return setError('O creditado passa do valor das vendas marcadas.');
    if (!isValidDate(data)) return setError('Use a data no formato dd/mm/aaaa.');
    if (!conta) return setError('Cadastre a conta onde o repasse caiu, em Contas bancárias.');
    try {
      await services.financeiro.conciliar({ itens: itens.map((i) => i.id), creditado: v, data, contaDestino: conta, referencia: ref.trim() });
      toast.show({ message: `Repasse de ${brl(v)} conciliado${taxa > 0 ? `, ${brl(taxa)} de taxa da operadora` : ''}.` });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível conciliar.');
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Conciliar repasse da operadora"
      subtitle={`${itens.length} ${itens.length === 1 ? 'venda' : 'vendas'}, ${brl(bruto)} no total. A venda não é lançada de novo.`}
      width={460}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => void confirm()}>
            Conciliar
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-2.5">
        <MoneyField label="Caiu na conta" value={creditado} onChange={(e) => setCreditado(e.target.value)} />
        <DateField label="Data do crédito" value={data} onChange={(e) => setData(e.target.value)} />
      </div>
      <SelectField label="Em qual conta" value={conta} onChange={(e) => setConta(e.target.value)} options={comSelo(banks.map((b) => ({ value: b.id, label: b.nome })), banks)} />
      <TextField label="Referência (opcional)" value={ref} placeholder="Ex.: semana de 23 a 29/11" onChange={(e) => setRef(e.target.value)} />
      {taxa > 0 && <p className="m-0 rounded-12 bg-bg px-3.5 py-3 text-14 text-body">A diferença de {brl(taxa)} fica registrada como taxa da operadora, nas despesas do mês.</p>}
      {error && (
        <span role="alert" className="text-13 font-medium text-bad-ink">
          {error}
        </span>
      )}
    </Modal>
  );
}

function TaxasDialog({ atuais, onClose, onDone }: { atuais: Maquininha['taxas']; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  // Uma linha por meio e uma por bandeira de vale (PAG-002); a do vale geral vale para quem não tem a sua.
  const [bandeiras, setBandeiras] = useState<string[]>([]);
  useEffect(() => {
    void services.configuracoes.bandeirasVale().then(setBandeiras, () => setBandeiras([]));
  }, []);
  const linhas: Array<{ chave: string; rotulo: string }> = [
    ...(Object.keys(MEIO) as RecebivelMaquininha['meio'][]).map((m) => ({ chave: m, rotulo: m === 'vale' ? 'Vale (geral)' : MEIO[m] })),
    ...bandeiras.map((b) => ({ chave: `vale:${b}`, rotulo: `Vale ${b}` })),
  ];
  const meios = linhas.map((l) => l.chave);
  const MEIO_DA = Object.fromEntries(linhas.map((l) => [l.chave, l.rotulo])) as Record<string, string>;
  const [form, setForm] = useState<Record<string, { taxa: string; prazo: string }>>(() =>
    Object.fromEntries(Object.entries(atuais).map(([m, v]) => [m, { taxa: v?.taxa != null ? String(v.taxa).replace('.', ',') : '', prazo: v?.prazoDias != null ? String(v.prazoDias) : '' }])),
  );
  const salvar = async () => {
    const taxas: Maquininha['taxas'] = {};
    for (const m of meios) {
      const f = form[m];
      const taxa = f?.taxa ? Number(f.taxa.replace(',', '.')) : null;
      const prazo = f?.prazo ? Number(f.prazo) : null;
      if ((taxa !== null && !(taxa >= 0 && taxa <= 100)) || (prazo !== null && !Number.isInteger(prazo))) {
        toast.show({ message: `Confira a taxa e o prazo de ${(MEIO_DA[m] ?? m).toLowerCase()}.` });
        return;
      }
      if (taxa !== null || prazo !== null) taxas[m] = { taxa, prazoDias: prazo };
    }
    try {
      await services.financeiro.definirTaxas(taxas);
      toast.show({ message: 'Taxas e prazos da maquininha salvos.' });
      onDone();
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível salvar.' });
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Taxas e prazos da maquininha"
      subtitle="Opcionais. Sem taxa, o sistema espera o valor cheio; sem prazo, não avisa atraso. Bandeira sem taxa própria usa a do vale geral."
      width={480}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => void salvar()}>
            Salvar
          </Button>
        </>
      }
    >
      {meios.map((m) => (
        <div key={m} className="grid grid-cols-[1fr_90px_90px] items-end gap-2">
          <span className="pb-3 text-14 font-semibold">{MEIO_DA[m]}</span>
          <TextField label="Taxa %" value={form[m]?.taxa ?? ''} inputMode="decimal" onChange={(e) => setForm({ ...form, [m]: { taxa: e.target.value, prazo: form[m]?.prazo ?? '' } })} />
          <TextField label="Dias" value={form[m]?.prazo ?? ''} inputMode="numeric" onChange={(e) => setForm({ ...form, [m]: { taxa: form[m]?.taxa ?? '', prazo: e.target.value } })} />
        </div>
      ))}
    </Modal>
  );
}
