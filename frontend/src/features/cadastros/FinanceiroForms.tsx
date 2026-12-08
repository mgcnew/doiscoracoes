import { useState } from 'react';
import { Banner, Button, ComboField, DateField, Icon, Modal, MoneyField, Radio, SelectField, Switch, TextField, useToast } from '@/components/ui';
import { usePending } from '@/hooks/usePending';
import { services } from '@/services';
import { possivelDuplicada, type Bill } from '@/domain/financeiro';
import { brl, brlInput, parseBRL } from '@/lib/format';
import { hojeDdMmAaaa, isValidDate } from '@/lib/date';
import { cx } from '@/lib/cx';
import { useFinanceiro } from '../financeiro/useFinanceiro';
import { comSelo } from '@/features/financeiro/comSelo';

interface FormProps {
  open: boolean;
  onClose: () => void;
}

/** Cadastro "Registrar despesa" (painel lateral). */
export function DespesaForm({ open, onClose }: FormProps) {
  const toast = useToast();
  const { categorias, origens, banks } = useFinanceiro();
  const pending = usePending();
  const [origem, setOrigem] = useState('');
  const [descricao, setDescricao] = useState('');
  const [valor, setValor] = useState('');
  const [data, setData] = useState(hojeDdMmAaaa);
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
    try {
      await services.financeiro.registrarDespesa({ descricao: descricao.trim(), valor: v, data, categoria, tipo, paga, origem: origem || origens[0]?.value });
    } catch (err) {
      return setErrors({ valor: err instanceof Error ? err.message : 'Não foi possível registrar.' });
    }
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
        <DateField label="Data" value={data} onChange={(e) => setData(e.target.value)} error={errors.data} />
        <SelectField label="Categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)} options={categorias.map((c) => ({ value: c, label: c }))} />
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
            Sim, já foi paga
          </Radio>
          <Radio name="paga" checked={!paga} onChange={() => setPaga(false)} className={radioCls(!paga)}>
            Não, vira conta a pagar
          </Radio>
        </div>
      </div>
      {paga && <SelectField label="Pago com" value={origem || origens[0]?.value || ''} onChange={(e) => setOrigem(e.target.value)} options={comSelo(origens, banks)} />}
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
  const { bills, categorias, fornecedoresConta } = useFinanceiro();
  const [fornecedor, setFornecedor] = useState('');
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
    if (!fornecedor.trim()) e.fornecedor = 'Diga de quem é a conta.';
    if (v === null || v <= 0) e.valor = 'Informe o valor.';
    if (!isValidDate(venc)) e.venc = 'Use o formato dd/mm/aaaa.';
    if (!Number.isInteger(n) || n < 1 || n > 48) e.parcelas = 'De 1 a 48.';
    if (linha && linha.replace(/\D/g, '').length < 44) e.linha = 'A linha digitável tem 47 ou 48 números.';
    setErrors(e);
    if (Object.keys(e).length || v === null) return;
    try {
      await services.financeiro.novaConta({ fornecedor: fornecedor.trim(), valor: v, vencimento: venc, parcelas: n, linhaDigitavel: linha.replace(/\D/g, '') || undefined, repetirMensal: repetir, categoria });
    } catch (err) {
      return setErrors({ valor: err instanceof Error ? err.message : 'Não foi possível salvar.' });
    }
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
      <ComboField
        label="Fornecedor ou descrição"
        value={fornecedor}
        sugestoes={fornecedoresConta}
        placeholder="Ex.: Energia elétrica"
        onChange={(e) => setFornecedor(e.target.value)}
        error={errors.fornecedor}
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <MoneyField label="Valor" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" error={errors.valor} />
        <DateField label="Vencimento" value={venc} onChange={(e) => setVenc(e.target.value)} error={errors.venc} />
        <TextField label="Parcelas" value={parcelas} onChange={(e) => setParcelas(e.target.value)} inputMode="numeric" error={errors.parcelas} />
      </div>
      <SelectField label="Categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)} options={categorias.map((c) => ({ value: c, label: c }))} />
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

/**
 * FNC-003: corrigir ou cancelar uma conta a pagar ainda sem pagamento. Conta paga se corrige
 * desfazendo o pagamento antes; a de salário muda pela ficha do funcionário.
 */
export function CorrigirContaForm({ conta, onClose }: { conta: Bill; onClose: () => void }) {
  const toast = useToast();
  const { categorias, bills } = useFinanceiro();
  const [fornecedor, setFornecedor] = useState(conta.fornecedor);
  const [descricao, setDescricao] = useState(conta.descricaoLancada ?? '');
  const [valor, setValor] = useState(brlInput(conta.total ?? conta.valor));
  const [venc, setVenc] = useState(conta.vencimento ?? `${conta.data}/2026`);
  const [categoria, setCategoria] = useState(conta.categoria);
  const [linha, setLinha] = useState(conta.linhaDigitavel ?? '');
  const [cancelando, setCancelando] = useState(false);
  // Conta com pagamento: primeiro desfaz (FNC-003), depois corrige. Lê a conta atual (pode ter vários pagamentos).
  const atual = bills.find((b) => b.id === conta.id) ?? conta;
  const comPagamento = !!atual.pago || !!atual.pagaEm;
  const [motivo, setMotivo] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const salvar = async () => {
    const v = parseBRL(valor);
    const e: Record<string, string> = {};
    if (!fornecedor.trim()) e.fornecedor = 'Diga de quem é a conta.';
    if (v === null || v <= 0) e.valor = 'Informe o valor.';
    if (!isValidDate(venc)) e.venc = 'Use o formato dd/mm/aaaa.';
    if (linha && linha.replace(/\D/g, '').length < 44) e.linha = 'A linha digitável tem 47 ou 48 números.';
    setErrors(e);
    if (Object.keys(e).length || v === null) return;
    setBusy(true);
    try {
      await services.financeiro.editarConta(conta.id, { fornecedor: fornecedor.trim(), descricao: descricao.trim() || null, categoria, valor: v, vencimento: venc, linhaDigitavel: linha.replace(/\D/g, '') || null });
      toast.show({ message: `Conta de ${fornecedor.trim()} corrigida.` });
      onClose();
    } catch (err) {
      setErrors({ valor: err instanceof Error ? err.message : 'Não foi possível salvar.' });
    } finally {
      setBusy(false);
    }
  };

  const desfazerPagamento = async () => {
    if (!motivo.trim()) return setErrors({ motivo: 'Diga por que o pagamento é desfeito.' });
    setBusy(true);
    try {
      await services.financeiro.desmarcarPaga(conta.id, motivo.trim());
      toast.show({ message: 'Pagamento desfeito. Agora dá para corrigir a conta.' });
      setMotivo('');
      setErrors({});
    } catch (err) {
      setErrors({ motivo: err instanceof Error ? err.message : 'Não foi possível desfazer.' });
    } finally {
      setBusy(false);
    }
  };

  const cancelar = async () => {
    if (!motivo.trim()) return setErrors({ motivo: 'Diga por que a conta sai.' });
    setBusy(true);
    try {
      await services.financeiro.cancelarConta(conta.id, motivo.trim());
      toast.show({ message: `Conta de ${conta.fornecedor} cancelada.` });
      onClose();
    } catch (err) {
      setErrors({ motivo: err instanceof Error ? err.message : 'Não foi possível cancelar.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      variant="drawer"
      width={480}
      title="Corrigir conta a pagar"
      subtitle="Enquanto não tem pagamento, a conta pode ser corrigida ou cancelada. Tudo fica registrado."
      footer={
        comPagamento ? (
          <>
            <Button onClick={onClose}>Fechar</Button>
            <Button variant="danger" loading={busy} onClick={() => void desfazerPagamento()}>
              Desfazer o pagamento
            </Button>
          </>
        ) : cancelando ? (
          <>
            <Button onClick={() => setCancelando(false)}>Voltar</Button>
            <Button variant="danger" loading={busy} onClick={() => void cancelar()}>
              Cancelar a conta
            </Button>
          </>
        ) : (
          <Button variant="primary" size="lg" block loading={busy} onClick={() => void salvar()}>
            Salvar correção
          </Button>
        )
      }
    >
      {comPagamento ? (
        <>
          <Banner tone="warning" title="Esta conta já tem pagamento">
            Para corrigir ou cancelar, desfaça o pagamento antes. O dinheiro volta para a conta ou para o caixa de onde saiu, e tudo fica registrado.
          </Banner>
          <TextField label="Motivo" value={motivo} placeholder="Ex.: valor lançado errado" onChange={(e) => setMotivo(e.target.value)} error={errors.motivo} />
        </>
      ) : cancelando ? (
        <>
          <p className="m-0 text-15 text-body">
            A conta de <strong className="text-ink">{conta.fornecedor}</strong>, {brl(conta.total ?? conta.valor)}, sai das contas a pagar e dos totais. O registro continua na auditoria.
          </p>
          <TextField label="Motivo" value={motivo} placeholder="Ex.: lançada em dobro" onChange={(e) => setMotivo(e.target.value)} error={errors.motivo} />
        </>
      ) : (
        <>
          <TextField label="Fornecedor ou descrição" value={fornecedor} onChange={(e) => setFornecedor(e.target.value)} error={errors.fornecedor} />
          <TextField label="Detalhe (opcional)" value={descricao} placeholder="Ex.: Boleto da NF 4821" onChange={(e) => setDescricao(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <MoneyField label="Valor" value={valor} onChange={(e) => setValor(e.target.value)} error={errors.valor} />
            <DateField label="Vencimento" value={venc} onChange={(e) => setVenc(e.target.value)} error={errors.venc} />
          </div>
          <SelectField label="Categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)} options={[...new Set([conta.categoria, ...categorias])].map((c) => ({ value: c, label: c }))} />
          <TextField label="Linha digitável do boleto (opcional)" value={linha} inputMode="numeric" onChange={(e) => setLinha(e.target.value)} error={errors.linha} />
          <Button variant="ghost" icon="lixeira" className="self-start px-0 text-bad-ink hover:bg-transparent hover:text-bad-ink" onClick={() => setCancelando(true)}>
            Cancelar esta conta
          </Button>
        </>
      )}
    </Modal>
  );
}
