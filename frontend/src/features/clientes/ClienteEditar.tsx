import { useState } from 'react';
import { Button, Checkbox, Modal, MoneyField, TextField, useToast } from '@/components/ui';
import { services } from '@/services';
import type { Customer } from '@/domain/clientes';
import { brlInput, parseBRL } from '@/lib/format';

/**
 * Editar cliente (CLI-001). Restrições só para quem vê as restrições completas; limite do fiado e
 * restrição de crédito (C-Q06, C-Q15) para proprietários e quem vê as restrições completas.
 */
export function ClienteEditar({ cliente, onClose, podeRestricao, podeCredito }: { cliente: Customer; onClose: () => void; podeRestricao: boolean; podeCredito: boolean }) {
  const toast = useToast();
  const [nome, setNome] = useState(cliente.nome);
  const [tel, setTel] = useState(cliente.tel);
  const [obs, setObs] = useState(cliente.observacoes ?? '');
  const [prefs, setPrefs] = useState(cliente.prefs.join(', '));
  const [restr, setRestr] = useState(cliente.restr ?? '');
  const [restrCurta, setRestrCurta] = useState(cliente.restrShort ?? '');
  const [limite, setLimite] = useState(cliente.limiteCredito != null ? brlInput(cliente.limiteCredito / 100) : '');
  const [semCredito, setSemCredito] = useState(!!cliente.restricaoCredito);
  const [erros, setErros] = useState<Record<string, string>>({});
  // FIN-032: telefone de outro cliente só avisa; o segundo "Salvar" confirma que é outra pessoa.
  const [avisoTelefone, setAvisoTelefone] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const salvar = async () => {
    const e: Record<string, string> = {};
    if (!nome.trim()) e.nome = 'Informe o nome.';
    if (tel.trim() && tel.replace(/\D/g, '').length < 10) e.tel = 'Telefone com DDD, ex.: (35) 99418-7720.';
    const limiteReais = limite.trim() ? parseBRL(limite) : null;
    if (limite.trim() && limiteReais == null) e.limite = 'Valor inválido.';
    setErros(e);
    if (Object.keys(e).length) return;
    setSalvando(true);
    try {
      await services.clientes.alterar(cliente.id, {
        nome: nome.trim(),
        tel: tel.trim(),
        observacoes: obs.trim(),
        prefs: prefs.split(',').map((p) => p.trim()).filter(Boolean),
        ...(podeRestricao && { restr: restr.trim(), restrShort: restrCurta.trim() }),
        confirmarTelefone: avisoTelefone,
      });
      const novoLimite = limiteReais == null ? null : Math.round(limiteReais * 100);
      if (podeCredito && (novoLimite !== (cliente.limiteCredito ?? null) || semCredito !== !!cliente.restricaoCredito)) {
        await services.clientes.definirCredito(cliente.id, novoLimite, semCredito);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível salvar.';
      if ((err as { codigo?: string }).codigo === 'telefone_repetido') {
        setAvisoTelefone(true);
        return setErros({ tel: `${msg} Salve de novo para confirmar.` });
      }
      return setErros({ nome: msg });
    } finally {
      setSalvando(false);
    }
    toast.show({ message: `${nome.trim()} atualizado.` });
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      variant="drawer"
      width={480}
      title="Editar cliente"
      footer={
        <Button variant="primary" size="lg" block loading={salvando} onClick={() => void salvar()}>
          Salvar
        </Button>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField label="Nome" value={nome} onChange={(e) => setNome(e.target.value)} error={erros.nome} />
        <TextField label="Telefone" value={tel} onChange={(e) => (setTel(e.target.value), setAvisoTelefone(false))} type="tel" inputMode="tel" error={erros.tel} />
      </div>
      <TextField label="Preferências" value={prefs} onChange={(e) => setPrefs(e.target.value)} hint="Separe por vírgula. Aparecem para quem atende." />
      <TextField label="Observações" value={obs} onChange={(e) => setObs(e.target.value)} />
      {podeRestricao && (
        <>
          <TextField label="Restrição de atendimento (completa)" value={restr} onChange={(e) => setRestr(e.target.value)} placeholder="Ex.: já deu calote; aceitar só pagamento antecipado" />
          <TextField label="Orientação para o atendente" value={restrCurta} onChange={(e) => setRestrCurta(e.target.value)} placeholder="Ex.: pagamento antecipado" hint="É o que aparece para quem não vê a restrição completa." />
        </>
      )}
      {podeCredito && (
        <fieldset className="m-0 flex flex-col gap-3 rounded-14 border border-line-2 p-4">
          <legend className="px-1 text-15 font-semibold">Fiado</legend>
          <MoneyField label="Limite do fiado" value={limite} onChange={(e) => setLimite(e.target.value)} hint={`Em branco, sem limite.${cliente.fiadoEmAberto ? ` Deve hoje ${brlInput(cliente.fiadoEmAberto / 100)}.` : ''}`} error={erros.limite} />
          <Checkbox checked={semCredito} onChange={setSemCredito}>
            Restrição de crédito: não deixar no fiado
          </Checkbox>
        </fieldset>
      )}
    </Modal>
  );
}
