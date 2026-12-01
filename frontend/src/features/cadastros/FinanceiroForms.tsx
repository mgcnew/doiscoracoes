import { useState } from 'react';
import { Banner, Button, Icon, Modal, MoneyField, Radio, SelectField, Switch, TextField, useToast } from '@/components/ui';
import { usePending } from '@/hooks/usePending';
import { services } from '@/services';
import { possivelDuplicada } from '@/domain/financeiro';
import { CATEGORIAS_FIN, FORNECEDORES_CONTA } from '@/mocks/financeiro';
import { brl, parseBRL } from '@/lib/format';
import { isValidDate } from '@/lib/date';
import { cx } from '@/lib/cx';
import { useFinanceiro } from '../financeiro/useFinanceiro';

interface FormProps {
  open: boolean;
  onClose: () => void;
}

/** Cadastro "Registrar despesa" (painel lateral). */
export function DespesaForm({ open, onClose }: FormProps) {
  const toast = useToast();
  const pending = usePending();
  const [descricao, setDescricao] = useState('');
  const [valor, setValor] = useState('');
  const [data, setData] = useState('28/11/2026');
  const [categoria, setCategoria] = useState('Manutenção');
  const [tipo, setTipo] = useState<'Fixa' | 'Variável'>('Variável');
  const [paga, setPaga] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = async () => {
    const v = parseBRL(valor);
    const e: Record<string, string> = {};
    if (!descricao.trim()) e.descricao = 'Diga o que foi pago.';
    if (v === null || v <= 0) e.valor = 'Informe o valor da despesa.';
    if (!isValidDate(data)) e.data = 'Use o formato dd/mm/aaaa.';
    setErrors(e);
    if (Object.keys(e).length || v === null) return;
    await services.financeiro.registrarDespesa({ descricao: descricao.trim(), valor: v, data, categoria, tipo, paga });
    toast.show({ message: paga ? `Despesa de ${brl(v)} registrada como paga.` : `Despesa de ${brl(v)} registrada. Virou conta a pagar.` });
    setDescricao('');
    setValor('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      variant="drawer"
      width={480}
      title="Registrar despesa"
      subtitle="Financeiro. Para o que já foi pago ou ainda será pago."
      footer={
        <Button variant="primary" size="lg" block onClick={() => void submit()}>
          Registrar despesa
        </Button>
      }
    >
      <TextField label="Descrição" value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: conserto do forno de pizza" error={errors.descricao} />
      <div className="grid grid-cols-2 gap-3">
        <MoneyField label="Valor" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" error={errors.valor} />
        <TextField label="Data" value={data} onChange={(e) => setData(e.target.value)} inputMode="numeric" error={errors.data} />
        <SelectField label="Categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)} options={CATEGORIAS_FIN.map((c) => ({ value: c, label: c }))} />
        <SelectField
          label="Tipo"
          value={tipo}
          onChange={(e) => setTipo(e.target.value === 'Fixa' ? 'Fixa' : 'Variável')}
          options={[
            { value: 'Variável', label: 'Variável' },
            { value: 'Fixa', label: 'Fixa' },
          ]}
        />
      </div>
      <div role="radiogroup" aria-label="Já foi paga?" className="flex flex-col gap-1.5">
        <span className="text-14 font-semibold">Já foi paga?</span>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Radio name="paga" checked={paga} onChange={() => setPaga(true)} className={radioCls(paga)}>
            Sim, pela conta principal
          </Radio>
          <Radio name="paga" checked={!paga} onChange={() => setPaga(false)} className={radioCls(!paga)}>
            Não, vira conta a pagar
          </Radio>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-14 font-semibold">
          Comprovante <span className="font-normal text-meta">(opcional)</span>
        </span>
        <button
          type="button"
          onClick={() => pending('Anexar comprovante')}
          className="flex h-14 items-center justify-center gap-2 rounded-12 border-[1.5px] border-dashed border-field bg-subtle font-semibold text-body"
        >
          <Icon name="camera" size={20} />
          Tirar foto ou escolher arquivo
        </button>
      </div>
    </Modal>
  );
}

const radioCls = (on: boolean) => cx('rounded-12 bg-surface px-3 text-15', on ? 'border-2 border-wine' : 'border border-line');

/** Cadastro "Nova conta a pagar" (painel lateral), com aviso de duplicidade. */
export function ContaForm({ open, onClose }: FormProps) {
  const toast = useToast();
  const { bills } = useFinanceiro();
  const [fornecedor, setFornecedor] = useState(FORNECEDORES_CONTA[0] ?? '');
  const [valor, setValor] = useState('');
  const [venc, setVenc] = useState('');
  const [parcelas, setParcelas] = useState('1');
  const [linha, setLinha] = useState('');
  const [repetir, setRepetir] = useState(false);
  const [categoria, setCategoria] = useState('Aluguel e fixas');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const v = parseBRL(valor);
  const dup = v !== null && isValidDate(venc) ? possivelDuplicada(bills, fornecedor, v, venc) : undefined;

  const submit = async () => {
    const e: Record<string, string> = {};
    const n = Number(parcelas);
    if (v === null || v <= 0) e.valor = 'Informe o valor.';
    if (!isValidDate(venc)) e.venc = 'Use o formato dd/mm/aaaa.';
    if (!Number.isInteger(n) || n < 1 || n > 48) e.parcelas = 'De 1 a 48.';
    if (linha && linha.replace(/\D/g, '').length < 44) e.linha = 'A linha digitável tem 47 ou 48 números.';
    setErrors(e);
    if (Object.keys(e).length || v === null) return;
    await services.financeiro.novaConta({ fornecedor, valor: v, vencimento: venc, parcelas: n, linhaDigitavel: linha.replace(/\D/g, '') || undefined, repetirMensal: repetir, categoria });
    toast.show({ message: `Conta de ${brl(v)} de ${fornecedor} salva.` });
    setValor('');
    setVenc('');
    setLinha('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      variant="drawer"
      width={480}
      title="Nova conta a pagar"
      subtitle="Boletos e compromissos que ainda vão vencer."
      footer={
        <Button variant="primary" size="lg" block onClick={() => void submit()}>
          Salvar conta a pagar
        </Button>
      }
    >
      <SelectField label="Fornecedor ou descrição" value={fornecedor} onChange={(e) => setFornecedor(e.target.value)} options={FORNECEDORES_CONTA.map((f) => ({ value: f, label: f }))} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <MoneyField label="Valor" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" error={errors.valor} />
        <TextField label="Vencimento" value={venc} onChange={(e) => setVenc(e.target.value)} placeholder="dd/mm/aaaa" inputMode="numeric" error={errors.venc} />
        <TextField label="Parcelas" value={parcelas} onChange={(e) => setParcelas(e.target.value)} inputMode="numeric" error={errors.parcelas} />
      </div>
      <SelectField label="Categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)} options={CATEGORIAS_FIN.map((c) => ({ value: c, label: c }))} />
      <TextField
        label={
          <>
            Linha digitável do boleto <span className="font-normal text-meta">(opcional, para copiar na hora de pagar)</span>
          </>
        }
        value={linha}
        onChange={(e) => setLinha(e.target.value)}
        placeholder="Cole aqui os números do boleto"
        inputMode="numeric"
        error={errors.linha}
      />
      <div className="flex items-center justify-between gap-3 rounded-12 border border-line-2 px-3.5 py-3">
        <span className="flex flex-col">
          <span className="font-semibold">Repetir todo mês</span>
          <span className="text-13 text-meta">Cria a próxima conta quando esta for paga</span>
        </span>
        <Switch checked={repetir} onChange={setRepetir} label="Repetir todo mês" />
      </div>
      {dup && (
        <Banner tone="warning" role="alert" title="Possível conta repetida">
          Já existe uma conta de {brl(dup.valor)} deste fornecedor com vencimento em {dup.data}. É a mesma?
        </Banner>
      )}
    </Modal>
  );
}
