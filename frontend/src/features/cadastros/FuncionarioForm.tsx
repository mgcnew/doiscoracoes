import { useState } from 'react';
import { Banner, Button, Modal, SelectField, TextField, useToast } from '@/components/ui';
import { PROFILES, type ProfileId } from '@/domain/access';
import { useLive } from '@/hooks/useLive';
import { services } from '@/services';
import { isValidDate } from '@/lib/date';
import type { Employee } from '@/domain/funcionarios';

const onlyDigits = (s: string) => s.replace(/\D/g, '');

/** Cadastro "Cadastrar funcionário" (painel lateral). */
export function FuncionarioForm({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (e: Employee) => void }) {
  const toast = useToast();
  const { funcoes } = useLive(services.funcionarios);
  const [nome, setNome] = useState('');
  const [apelido, setApelido] = useState('');
  const [funcao, setFuncao] = useState('Atendente');
  const [inicio, setInicio] = useState('01/12/2026');
  const [cel, setCel] = useState('');
  const [perfil, setPerfil] = useState<ProfileId>('atendente');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = async () => {
    const e: Record<string, string> = {};
    if (nome.trim().split(/\s+/).length < 2) e.nome = 'Informe nome e sobrenome.';
    if (!isValidDate(inicio)) e.inicio = 'Use o formato dd/mm/aaaa.';
    if (cel && onlyDigits(cel).length < 10) e.cel = 'Celular com DDD, ex.: (35) 99201-3348.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const parts = nome.trim().split(/\s+/);
    const chamado = apelido.trim() || parts[0] || nome;
    const f = await services.funcionarios.cadastrar({ nome: nome.trim(), apelido: apelido.trim() || undefined, funcao, desde: inicio, celular: cel.trim() || undefined, perfil });
    onSave(f);
    toast.show({ message: `${chamado} cadastrada. No protótipo nenhum código de acesso é gerado.` });
    setNome('');
    setApelido('');
    setCel('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      variant="drawer"
      width={520}
      title="Cadastrar funcionário"
      subtitle="Para vales, consumos e acesso ao sistema. Não é folha de pagamento."
      footer={
        <Button variant="primary" size="lg" block onClick={() => void submit()}>
          Cadastrar
        </Button>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField label="Nome completo" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" error={errors.nome} />
        <TextField label="Como é chamado(a)" value={apelido} onChange={(e) => setApelido(e.target.value)} />
        <SelectField label="Função" value={funcao} onChange={(e) => setFuncao(e.target.value)} options={funcoes.map((f) => ({ value: f, label: f }))} />
        <TextField label="Começou em" value={inicio} onChange={(e) => setInicio(e.target.value)} inputMode="numeric" error={errors.inicio} />
        <TextField label="Celular" value={cel} onChange={(e) => setCel(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" placeholder="(35) 99999-9999" error={errors.cel} />
        <SelectField label="Perfil de acesso" value={perfil} onChange={(e) => setPerfil(e.target.value as ProfileId)} options={PROFILES.filter((p) => p.id !== 'proprietario').map((p) => ({ value: p.id, label: p.label }))} />
      </div>
      <Banner tone="info" title="Código de acesso">
        Ao salvar, o sistema real criará um código de 4 números para a pessoa entrar. Nesta versão de demonstração nenhum código é criado.
      </Banner>
    </Modal>
  );
}
