import { useState } from 'react';
import { Button, Modal, TextField, useToast } from '@/components/ui';
import { services } from '@/services';
import type { Customer } from '@/domain/clientes';
import { EnderecoCampos } from '@/components/endereco/EnderecoCampos';
import { ENDERECO_VAZIO, faltaNoEndereco, montarEndereco, type CamposEndereco } from '@/domain/endereco';

/** Cadastro "Cadastrar cliente" (painel lateral). */
export function ClienteForm({ open, onClose, onSave, canSeeRestriction }: { open: boolean; onClose: () => void; onSave: (c: Customer) => void; canSeeRestriction: boolean }) {
  const toast = useToast();
   const [nome, setNome] = useState('');
  const [tel, setTel] = useState('');
  // CLI-004: endereço opcional no cadastro, em campos com o CEP.
  const [campos, setCampos] = useState<CamposEndereco>(ENDERECO_VAZIO);
  const comEndereco = [campos.cep, campos.rua, campos.numero, campos.bairro].some((x) => x.trim());
  const [prefs, setPrefs] = useState('');
  const [restr, setRestr] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  // FIN-032: telefone de outro cliente só avisa; o segundo "Salvar" confirma que é outra pessoa.
  const [avisoTelefone, setAvisoTelefone] = useState(false);

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!nome.trim()) e.nome = 'Informe o nome.';
    if (tel.replace(/\D/g, '').length < 10) e.tel = 'Telefone com DDD, ex.: (35) 99418-7720.';
    if (comEndereco && faltaNoEndereco(campos)) e.endereco = faltaNoEndereco(campos) ?? '';
    setErrors(e);
    if (Object.keys(e).length) return;
    let c;
    try {
      c = await services.clientes.cadastrar({
        nome: nome.trim(),
        tel: tel.trim(),
        endereco: comEndereco ? montarEndereco(campos) : undefined,
        prefs: prefs.split(',').map((p) => p.trim()).filter(Boolean),
        restr: (canSeeRestriction && restr.trim()) || undefined,
        confirmarTelefone: avisoTelefone,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível cadastrar.';
      if ((err as { codigo?: string }).codigo === 'telefone_repetido') {
        setAvisoTelefone(true);
        return setErrors({ tel: `${msg} Salve de novo para confirmar.` });
      }
      return setErrors({ nome: msg });
    }
    setAvisoTelefone(false);
    onSave(c);
    toast.show({ message: `${nome.trim()} cadastrado.` });
    setNome('');
    setTel('');
    setCampos(ENDERECO_VAZIO);
    setPrefs('');
    setRestr('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      variant="drawer"
      width={480}
      title="Cadastrar cliente"
      subtitle="Também é criado sozinho quando alguém pede pelo cardápio digital."
      footer={
        <Button variant="primary" size="lg" block onClick={() => void submit()}>
          Cadastrar cliente
        </Button>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField label="Nome" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" error={errors.nome} />
        <TextField label="Telefone" value={tel} onChange={(e) => setTel(e.target.value)} type="tel" inputMode="tel" placeholder="(35) 99999-9999" error={errors.tel} />
      </div>
      <fieldset className="m-0 flex flex-col gap-2 rounded-14 border border-line-2 p-4">
        <legend className="px-1 text-15 font-semibold">Endereço (opcional)</legend>
        <EnderecoCampos valor={campos} onChange={setCampos} />
        {errors.endereco && (
          <span role="alert" className="text-13 font-semibold text-bad-ink">
            {errors.endereco}
          </span>
        )}
        <span className="text-13 text-meta">Outros endereços, depois, em Editar.</span>
      </fieldset>
      <TextField
        label={
          <>
            Preferências <span className="font-normal text-meta">(aparecem para quem atende)</span>
          </>
        }
        value={prefs}
        onChange={(e) => setPrefs(e.target.value)}
        placeholder="Ex.: pizza sem azeitona, paga no Pix"
        hint="Separe por vírgula."
      />
      {canSeeRestriction && (
        <TextField
          label={
            <>
              Restrição de atendimento <span className="font-normal text-meta">(visível só para proprietários e gerentes)</span>
            </>
          }
          value={restr}
          onChange={(e) => setRestr(e.target.value)}
          placeholder="Ex.: aceitar só pagamento antecipado"
        />
      )}
    </Modal>
  );
}
