import { useState } from 'react';
import { Button, Icon, Modal, TextField, useToast } from '@/components/ui';
import { usePending } from '@/hooks/usePending';
import type { Customer } from '@/mocks/clientes';

/** Cadastro "Cadastrar cliente" (painel lateral). */
export function ClienteForm({ open, onClose, onSave, canSeeRestriction }: { open: boolean; onClose: () => void; onSave: (c: Customer) => void; canSeeRestriction: boolean }) {
  const toast = useToast();
  const pending = usePending();
  const [nome, setNome] = useState('');
  const [tel, setTel] = useState('');
  const [endereco, setEndereco] = useState('');
  const [prefs, setPrefs] = useState('');
  const [restr, setRestr] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = () => {
    const e: Record<string, string> = {};
    if (!nome.trim()) e.nome = 'Informe o nome.';
    if (tel.replace(/\D/g, '').length < 10) e.tel = 'Telefone com DDD, ex.: (35) 99418-7720.';
    setErrors(e);
    if (Object.keys(e).length) return;
    onSave({
      id: `c${Date.now()}`,
      nome: nome.trim(),
      tel: tel.trim(),
      desde: 'novembro de 2026',
      resumo: 'Cliente novo.',
      pedidos: '0 pedidos',
      restr: restr.trim() || undefined,
      restrShort: restr.trim() || undefined,
      contatos: [{ icon: 'tel', v: tel.trim(), label: 'Celular' }, ...(endereco.trim() ? [{ icon: 'local' as const, v: endereco.trim(), label: 'Casa, taxa calculada pela rota' }] : [])],
      prefs: prefs.split(',').map((p) => p.trim()).filter(Boolean),
      hist: [],
    });
    toast.show({ message: `${nome.trim()} cadastrado.` });
    setNome('');
    setTel('');
    setEndereco('');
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
        <Button variant="primary" size="lg" block onClick={submit}>
          Cadastrar cliente
        </Button>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField label="Nome" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" error={errors.nome} />
        <TextField label="Telefone" value={tel} onChange={(e) => setTel(e.target.value)} type="tel" inputMode="tel" placeholder="(35) 99999-9999" error={errors.tel} />
      </div>
      <TextField label="Endereço" value={endereco} onChange={(e) => setEndereco(e.target.value)} placeholder="Rua, número, bairro" hint="A taxa de entrega por rota será calculada pelo backend." />
      <button type="button" onClick={() => pending('Adicionar outro endereço')} className="flex min-h-11 items-center gap-2 self-start border-0 bg-transparent p-0 font-semibold text-wine">
        <Icon name="novo" size={18} />
        Adicionar endereço
      </button>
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
