import { useState } from 'react';
import { Banner, Button, DateField, Modal, Segmented, SelectField, Switch, TextField } from '@/components/ui';
import { PROFILES, type ProfileId } from '@/domain/access';
import { services } from '@/services';
import { hojeDdMmAaaa, isValidDate } from '@/lib/date';

const onlyDigits = (s: string) => s.replace(/\D/g, '');

/**
 * "Cadastrar funcionário" (painel lateral). FUN-001: o acesso ao sistema é opcional; sem ele, não há
 * perfil nem PIN (ex.: ajudante de cozinha). A ficha completa e o salário vêm depois, na ficha.
 */
export function FuncionarioForm({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (r: { id: string; nome: string; pin: string | null }) => void }) {
  const funcoes = services.funcionarios.funcoes;
  const [nome, setNome] = useState('');
  const [apelido, setApelido] = useState('');
  const [funcao, setFuncao] = useState(funcoes[0] ?? 'Atendente');
  const [admissao, setAdmissao] = useState(hojeDdMmAaaa);
  const [cel, setCel] = useState('');
  const [acesso, setAcesso] = useState(true);
  const [perfil, setPerfil] = useState<ProfileId>('atendente');
  const [tela, setTela] = useState<'mesas' | 'pedidos'>('mesas');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  const limpar = () => {
    setNome('');
    setApelido('');
    setCel('');
    setAcesso(true);
    setErrors({});
  };

  const submit = async () => {
    const e: Record<string, string> = {};
    if (nome.trim().split(/\s+/).length < 2) e.nome = 'Informe nome e sobrenome.';
    if (admissao && !isValidDate(admissao)) e.admissao = 'Use o formato dd/mm/aaaa.';
    if (cel && onlyDigits(cel).length < 10) e.cel = 'Celular com DDD, ex.: (35) 99201-3348.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSalvando(true);
    try {
      const r = await services.funcionarios.cadastrar({
        nome: nome.trim(),
        apelido: apelido.trim() || undefined,
        funcao,
        celular: cel.trim() || undefined,
        admissao: admissao || undefined,
        acesso,
        ...(acesso && { perfil, telaInicial: tela }),
      });
      onSave({ id: r.id, nome: apelido.trim() || nome.trim().split(/\s+/)[0] || nome, pin: r.pin });
      limpar();
      onClose();
    } catch (err) {
      setErrors({ geral: err instanceof Error ? err.message : 'Não foi possível cadastrar.' });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      variant="drawer"
      width={520}
      title="Cadastrar funcionário"
      subtitle="Dados pessoais, salário e documentos ficam na ficha, depois do cadastro."
      footer={
        <div className="flex w-full flex-col gap-2">
          {errors.geral && (
            <span role="alert" className="text-13 font-semibold text-bad-ink">
              {errors.geral}
            </span>
          )}
          <Button variant="primary" size="lg" block loading={salvando} onClick={() => void submit()}>
            Cadastrar
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField label="Nome completo" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="off" error={errors.nome} wrapperClassName="sm:col-span-2" />
        <TextField label="Como é chamado(a)" value={apelido} onChange={(e) => setApelido(e.target.value)} />
        <SelectField label="Função" value={funcao} onChange={(e) => setFuncao(e.target.value)} options={funcoes.map((f) => ({ value: f, label: f }))} />
        <DateField label="Admissão" value={admissao} onChange={(e) => setAdmissao(e.target.value)} error={errors.admissao} />
        <TextField label="Celular" value={cel} onChange={(e) => setCel(e.target.value)} type="tel" inputMode="tel" placeholder="(35) 99999-9999" error={errors.cel} />
      </div>

      <div className="flex items-center justify-between gap-4 border-y border-line-3 py-3.5">
        <span className="flex flex-col gap-0.5">
          <strong className="font-semibold">Vai usar o sistema</strong>
          <span className="text-13 text-support">{acesso ? 'Recebe um código de acesso de 4 números.' : 'Fica só no cadastro: sem código, não aparece na tela de entrada.'}</span>
        </span>
        <Switch checked={acesso} onChange={setAcesso} label="Vai usar o sistema" />
      </div>

      {acesso && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SelectField
            label="Perfil de acesso"
            value={perfil}
            onChange={(e) => setPerfil(e.target.value as ProfileId)}
            options={PROFILES.filter((p) => p.id !== 'proprietario').map((p) => ({ value: p.id, label: p.label }))}
          />
          {perfil === 'atendente' && (
            <div className="flex flex-col gap-1.5">
              <span className="text-14 font-semibold">Tela inicial</span>
              <Segmented
                label="Tela inicial"
                value={tela}
                onChange={setTela}
                options={[
                  { value: 'mesas', label: 'Mesas' },
                  { value: 'pedidos', label: 'Pedidos' },
                ]}
              />
            </div>
          )}
        </div>
      )}
      {services.funcionarios.demo && (
        <Banner tone="info" title="Demonstração">
          Nada é guardado no servidor e nenhum código de acesso é criado.
        </Banner>
      )}
    </Modal>
  );
}
