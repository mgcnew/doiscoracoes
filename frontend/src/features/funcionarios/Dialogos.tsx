import { useState } from 'react';
import { Banner, Button, DateField, Modal, MoneyField, Segmented, SelectField, TextField } from '@/components/ui';
import { PROFILES, type ProfileId } from '@/domain/access';
import { useFinanceiro } from '@/features/financeiro/useFinanceiro';
import { comSelo } from '@/features/financeiro/comSelo';
import { services } from '@/services';
import { hojeDdMmAaaa, isValidDate } from '@/lib/date';
import { brl, brlInput, parseBRL } from '@/lib/format';

/** Mostra o PIN provisório uma única vez (D-11). */
export function PinDialog({ dados, onClose }: { dados: { nome: string; pin: string } | null; onClose: () => void }) {
  return (
    <Modal
      open={!!dados}
      onClose={onClose}
      title={`Código de acesso de ${dados?.nome ?? ''}`}
      footer={
        <Button variant="primary" className="w-full" onClick={onClose}>
          Já anotei
        </Button>
      }
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="text-14 text-body">Entregue este código à pessoa. Ele aparece só agora.</span>
        <span aria-label="Código provisório" className="font-display text-[44px] font-semibold tracking-[0.3em]">
          {dados?.pin}
        </span>
        <span className="text-13 text-meta">No primeiro acesso, o sistema pede para a pessoa escolher um código só dela.</span>
      </div>
    </Modal>
  );
}

/** FUN-001: dá acesso ao sistema a quem só tinha cadastro. */
export function AcessoDialog({ nome, onClose, onFeito }: { nome: string; onClose: () => void; onFeito: (perfil: ProfileId, tela: 'mesas' | 'pedidos') => Promise<void> }) {
  const [perfil, setPerfil] = useState<ProfileId>('atendente');
  const [tela, setTela] = useState<'mesas' | 'pedidos'>('mesas');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  return (
    <Modal
      open
      onClose={onClose}
      title={`Dar acesso a ${nome}`}
      subtitle="A pessoa recebe um código de 4 números para entrar no sistema."
      width={440}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button
            variant="primary"
            loading={salvando}
            onClick={async () => {
              setSalvando(true);
              try {
                await onFeito(perfil, tela);
              } catch (e) {
                setErro(e instanceof Error ? e.message : 'Não foi possível dar acesso.');
              } finally {
                setSalvando(false);
              }
            }}
          >
            Gerar código
          </Button>
        </>
      }
    >
      <SelectField label="Perfil de acesso" value={perfil} onChange={(e) => setPerfil(e.target.value as ProfileId)} options={PROFILES.filter((p) => p.id !== 'proprietario').map((p) => ({ value: p.id, label: p.label }))} />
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
      <p className="m-0 text-13 text-meta">As permissões começam pelo padrão do perfil e se ajustam em Usuários e permissões.</p>
      {erro && (
        <span role="alert" className="text-13 font-semibold text-bad-ink">
          {erro}
        </span>
      )}
    </Modal>
  );
}

/** Desligamento: sem acesso e sem as contas de salário depois da data (FUN-001, FUN-002). */
export function DesligarDialog({ nome, temSalario, onClose, onFeito }: { nome: string; temSalario: boolean; onClose: () => void; onFeito: (data: string, motivo: string) => Promise<void> }) {
  const [data, setData] = useState(hojeDdMmAaaa);
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const confirmar = async () => {
    if (!isValidDate(data)) return setErro('Use a data no formato dd/mm/aaaa.');
    if (!motivo.trim()) return setErro('Escreva o motivo do desligamento.');
    setSalvando(true);
    try {
      await onFeito(data, motivo.trim());
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível desligar.');
    } finally {
      setSalvando(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Desligar ${nome}`}
      width={460}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" loading={salvando} onClick={() => void confirmar()}>
            Desligar
          </Button>
        </>
      }
    >
      <DateField label="Data do desligamento" value={data} onChange={(e) => setData(e.target.value)} />
      <TextField label="Motivo" value={motivo} placeholder="Ex.: pediu para sair" onChange={(e) => setMotivo(e.target.value)} />
      <Banner tone="warning" title="O que acontece">
        {nome} perde o acesso ao sistema{temSalario ? ' e as contas de salário depois desta data, ainda sem pagamento, são canceladas' : ''}. Nada é apagado: a ficha, os documentos e o histórico ficam.
      </Banner>
      {erro && (
        <span role="alert" className="text-13 font-semibold text-bad-ink">
          {erro}
        </span>
      )}
    </Modal>
  );
}

/** FIN-011: adiantamento pelo caixa ou por uma conta, ou acerto (desconto) até o saldo. */
export function AdiantamentoDialog({ tipo, pessoa, saldo, onClose, onFeito }: { tipo: 'adiantamento' | 'acerto'; pessoa: { id: string; nome: string }; saldo: number; onClose: () => void; onFeito: () => void }) {
  const { origens, banks } = useFinanceiro();
  const opcoes = comSelo(origens.length ? origens : [{ value: 'caixa', label: 'Dinheiro do caixa' }], banks);
  const [valor, setValor] = useState(tipo === 'acerto' && saldo > 0 ? brlInput(saldo) : '');
  const [motivo, setMotivo] = useState('');
  const [origem, setOrigem] = useState(opcoes.find((o) => o.value === 'caixa')?.value ?? opcoes[0]?.value ?? 'caixa');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const confirmar = async () => {
    const v = parseBRL(valor);
    if (v === null || v <= 0) return setErro('Informe o valor.');
    if (tipo === 'acerto' && v > saldo) return setErro(`O saldo em aberto é ${brl(saldo)}.`);
    setSalvando(true);
    try {
      const m = motivo.trim() || (tipo === 'adiantamento' ? 'Adiantamento' : 'Descontado no pagamento');
      if (tipo === 'adiantamento') await services.financeiro.adiantar({ pessoaId: pessoa.id, valor: v, motivo: m, origem });
      else await services.financeiro.acertarAdiantamento({ pessoaId: pessoa.id, valor: v, motivo: m });
      onFeito();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível registrar.');
    } finally {
      setSalvando(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={tipo === 'adiantamento' ? `Adiantamento para ${pessoa.nome}` : `Acerto com ${pessoa.nome}`}
      subtitle={tipo === 'adiantamento' ? 'Dinheiro adiantado, descontado no acerto.' : `Em aberto: ${brl(saldo)}. O que sobrar fica para o próximo acerto.`}
      width={440}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" loading={salvando} onClick={() => void confirmar()}>
            Registrar
          </Button>
        </>
      }
    >
      <MoneyField label={tipo === 'adiantamento' ? 'Valor' : 'Valor descontado'} value={valor} placeholder="0,00" onChange={(e) => setValor(e.target.value)} />
      {tipo === 'adiantamento' && <SelectField label="Saiu de" value={origem} onChange={(e) => setOrigem(e.target.value)} options={opcoes} />}
      <TextField label="Motivo" value={motivo} placeholder={tipo === 'adiantamento' ? 'Ex.: vale em dinheiro' : 'Ex.: descontado no salário de dezembro'} onChange={(e) => setMotivo(e.target.value)} />
      {erro && (
        <span role="alert" className="text-13 font-semibold text-bad-ink">
          {erro}
        </span>
      )}
    </Modal>
  );
}
