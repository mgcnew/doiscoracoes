import { useState } from 'react';
import { Banner, Button, DateField, Modal, MoneyField, Segmented, SelectField, Switch, TextArea, TextField } from '@/components/ui';
import { DIAS_DA_SEMANA, cpfValido, descreverPagamento, mascararCpf, type Ficha, type Pagamento, type Periodicidade } from '@/domain/funcionarios';
import { isValidDate } from '@/lib/date';
import { brlInput, parseBRL } from '@/lib/format';

const DIAS_DO_MES = Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: `Dia ${i + 1}` }));
const SEMANA = DIAS_DA_SEMANA.map((d, i) => ({ value: String(i), label: d[0]?.toUpperCase() + d.slice(1) }));

/**
 * Ficha do funcionário (FUN-001, FUN-002): dados pessoais, admissão e salário. Só os proprietários
 * abrem. O salário vira conta a pagar a cada pagamento; mudar o valor refaz as contas futuras ainda
 * sem pagamento.
 */
export function FichaForm({ nome, inicial, foco, onClose, onSalvar, fazEntregas }: { fazEntregas?: boolean; nome: string; inicial: Ficha; foco?: 'salario'; onClose: () => void; onSalvar: (f: Ficha) => Promise<void> }) {
  const [f, setF] = useState(inicial);
  const [temSalario, setTemSalario] = useState(!!inicial.pagamento || foco === 'salario');
  const [valor, setValor] = useState(inicial.pagamento ? brlInput(inicial.pagamento.valor) : '');
  const [noite, setNoite] = useState(inicial.pagamento?.diariaNoite != null ? brlInput(inicial.pagamento.diariaNoite) : '');
  const [periodicidade, setPeriodicidade] = useState<Periodicidade>(inicial.pagamento?.periodicidade ?? 'mensal');
  const [dias, setDias] = useState<Record<Periodicidade, number[]>>({
    diario: [],
    mensal: inicial.pagamento?.periodicidade === 'mensal' ? inicial.pagamento.dias : [5],
    quinzenal: inicial.pagamento?.periodicidade === 'quinzenal' ? inicial.pagamento.dias : [5, 20],
    semanal: inicial.pagamento?.periodicidade === 'semanal' ? inicial.pagamento.dias : [5],
  });
  const [erros, setErros] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const set = (p: Partial<Ficha>) => setF((x) => ({ ...x, ...p }));

  const v = parseBRL(valor);
  const diariaNoite = periodicidade === 'diario' && noite.trim() ? parseBRL(noite) : null;
  const pagamento: Pagamento | null = temSalario && v && v > 0 ? { valor: v, ...(diariaNoite != null && { diariaNoite }), periodicidade, dias: dias[periodicidade] } : null;

  const salvar = async () => {
    const e: Record<string, string> = {};
    if (f.cpf && !cpfValido(f.cpf)) e.cpf = 'CPF inválido: confira os números.';
    if (f.nascimento && !isValidDate(f.nascimento)) e.nascimento = 'Use dd/mm/aaaa.';
    if (f.admissao && !isValidDate(f.admissao)) e.admissao = 'Use dd/mm/aaaa.';
    if (temSalario && periodicidade === 'diario' && noite.trim() && (!diariaNoite || diariaNoite < 0.01)) e.noite = 'Informe um valor positivo ou deixe em branco.';
    if (temSalario && !pagamento) e.valor = 'Informe o valor de cada pagamento.';
    if (temSalario && periodicidade === 'quinzenal' && dias.quinzenal[0] === dias.quinzenal[1]) e.dias = 'Escolha dois dias diferentes.';
    setErros(e);
    if (Object.keys(e).length) return;
    setSalvando(true);
    try {
      await onSalvar({ ...f, pagamento: temSalario ? pagamento : null });
    } catch (err) {
      setErros({ geral: err instanceof Error ? err.message : 'Não foi possível salvar.' });
    } finally {
      setSalvando(false);
    }
  };

  const mudouSalario = JSON.stringify(inicial.pagamento) !== JSON.stringify(temSalario ? pagamento : null);

  return (
    <Modal
      open
      onClose={onClose}
      variant="drawer"
      width={560}
      title={`Ficha de ${nome}`}
      subtitle="Dados pessoais e salário: só os proprietários veem."
      footer={
        <div className="flex w-full flex-col gap-2">
          {erros.geral && (
            <span role="alert" className="text-13 font-semibold text-bad-ink">
              {erros.geral}
            </span>
          )}
          <Button variant="primary" size="lg" block loading={salvando} onClick={() => void salvar()}>
            Salvar ficha
          </Button>
        </div>
      }
    >
      <section className="flex flex-col gap-3">
        <h3 className="m-0 text-16 font-semibold">Dados pessoais</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField label="CPF" value={f.cpf} inputMode="numeric" placeholder="000.000.000-00" onChange={(e) => set({ cpf: mascararCpf(e.target.value) })} error={erros.cpf} />
          <TextField label="RG" value={f.rg} onChange={(e) => set({ rg: e.target.value })} />
          <DateField label="Nascimento" value={f.nascimento} onChange={(e) => set({ nascimento: e.target.value })} error={erros.nascimento} />
          <DateField label="Admissão" value={f.admissao} onChange={(e) => set({ admissao: e.target.value })} error={erros.admissao} hint="O salário começa a contar daqui." />
        </div>
        <TextField label="Endereço" value={f.endereco} placeholder="Rua, número, bairro, cidade" onChange={(e) => set({ endereco: e.target.value })} />
        <TextField label="Contato de emergência" value={f.contatoEmergencia} placeholder="Nome, parentesco e telefone" onChange={(e) => set({ contatoEmergencia: e.target.value })} />
        <TextField label="Chave Pix ou conta para pagamento" value={f.dadosPagamento} onChange={(e) => set({ dadosPagamento: e.target.value })} />
        <TextArea label="Observações" value={f.observacoes} rows={3} onChange={(e) => set({ observacoes: e.target.value })} />
      </section>

      <section className="flex flex-col gap-3 border-t border-line-2 pt-4">
        <div className="flex items-center justify-between gap-4">
          <span className="flex flex-col gap-0.5">
            <h3 className="m-0 text-16 font-semibold">Salário</h3>
            <span className="text-13 text-support">{periodicidade === 'diario' ? 'Diária por turno trabalhado.' : 'Cada pagamento vira uma conta a pagar, na categoria Funcionários.'}</span>
          </span>
          <Switch checked={temSalario} onChange={setTemSalario} label={periodicidade === 'diario' ? 'Incluir diária no acerto' : 'Lançar o salário em Contas a pagar'} />
        </div>
        {temSalario && (
          <>
            <Segmented
              label="Periodicidade" className="max-sm:grid! max-sm:grid-cols-2"
              value={periodicidade}
              onChange={setPeriodicidade}
              options={[
                { value: 'mensal', label: 'Mensal' },
                { value: 'quinzenal', label: 'Quinzenal' },
                { value: 'semanal', label: 'Semanal' },
                { value: 'diario', label: 'Diário' },
              ]}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <MoneyField
                label={periodicidade === 'mensal' ? 'Valor por mês' : periodicidade === 'quinzenal' ? 'Valor de cada quinzena' : periodicidade === 'diario' ? 'Diária do almoço' : 'Valor por semana'}
                value={valor}
                placeholder="0,00"
                onChange={(e) => setValor(e.target.value)}
                error={erros.valor}
              />
              {periodicidade === 'diario' ? (
                <MoneyField label="Diária da noite" value={noite} placeholder={valor || 'Mesmo valor do almoço'} error={erros.noite} onChange={e => setNoite(e.target.value)} />
              ) : periodicidade === 'semanal' ? (
                <SelectField label="Dia do pagamento" value={String(dias.semanal[0])} options={SEMANA} onChange={(e) => setDias({ ...dias, semanal: [Number(e.target.value)] })} />
              ) : periodicidade === 'mensal' ? (
                <SelectField label="Dia do pagamento" value={String(dias.mensal[0])} options={DIAS_DO_MES} onChange={(e) => setDias({ ...dias, mensal: [Number(e.target.value)] })} />
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {[0, 1].map((k) => (
                    <SelectField
                      key={k}
                      label={k === 0 ? '1º pagamento' : '2º pagamento'}
                      value={String(dias.quinzenal[k])}
                      options={DIAS_DO_MES}
                      error={k === 1 ? erros.dias : undefined}
                      onChange={(e) => setDias({ ...dias, quinzenal: dias.quinzenal.map((d, j) => (j === k ? Number(e.target.value) : d)) })}
                    />
                  ))}
                </div>
              )}
            </div>
            {periodicidade === 'diario' && <p className="m-0 text-14 text-support">Deixe a noite em branco para usar o valor do almoço. {fazEntregas ? 'Na entrega, a diária soma às taxas no acerto. Nas outras funções, entra em Contas a pagar.' : 'Confirme a presença na escala para lançar a diária em Contas a pagar.'}</p>}
            {pagamento && periodicidade !== 'diario' && <p className="m-0 text-14 text-body">Vai lançar {descreverPagamento(pagamento)}. Dia que não existe no mês (31 em novembro) vira o último dia.</p>}
          </>
        )}
        {mudouSalario && inicial.pagamento && inicial.pagamento.periodicidade !== 'diario' && (
          <Banner tone="info" title="As próximas contas de salário serão refeitas">
            As contas futuras ainda sem pagamento saem e entram as novas. As já pagas não mudam.
          </Banner>
        )}
        <p className="m-0 text-13 text-meta">Não é folha de pagamento: INSS, FGTS, 13º e férias ficam com o contador e entram como conta avulsa. Adiantamentos se acertam à mão.</p>
      </section>
    </Modal>
  );
}
