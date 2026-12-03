import { useCallback, useEffect, useState } from 'react';
import { Button, Card, LoadingRows, Modal, MoneyField, SelectField, TextField, useToast } from '@/components/ui';
import { useUser } from '@/app/session';
import { services } from '@/services';
import type { Repasses } from '@/services/contracts/financeiro';
import { brl, parseBRL } from '@/lib/format';
import { cx } from '@/lib/cx';
import { useFinanceiro } from './useFinanceiro';
import { comSelo } from '@/features/financeiro/comSelo';

const NOME = { servico: 'Taxa de serviço', gorjeta: 'Gorjeta' } as const;

/**
 * Seção 5.5: taxa de serviço e gorjeta repassadas à equipe só depois de recebidas e com o
 * restaurante (FIN-059, FIN-060). Adiantamentos de funcionários (FIN-011). Sem folha automática.
 */
export function RepassesTab() {
  const toast = useToast();
  const user = useUser();
  const dono = user.profile === 'proprietario';
  const [dados, setDados] = useState<Repasses | null>(null);
  const [dialogo, setDialogo] = useState<null | { tipo: 'repasse'; categoria: 'servico' | 'gorjeta' } | { tipo: 'adiantamento' } | { tipo: 'acerto'; pessoaId: string }>(null);
  const carregar = useCallback(() => {
    services.financeiro
      .repasses()
      .then(setDados)
      .catch((e: unknown) => toast.show({ message: e instanceof Error ? e.message : 'Não foi possível carregar.' }));
  }, [toast]);
  useEffect(carregar, [carregar]);
  if (!dados) return <LoadingRows rows={3} label="Carregando repasses" />;
  const fechar = () => {
    setDialogo(null);
    carregar();
  };

  return (
    <div role="tabpanel" className="flex flex-col gap-4">
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))' }}>
        {(['servico', 'gorjeta'] as const).map((c) => {
          const d = dados[c];
          const negativo = d.disponivel < 0;
          return (
            <Card key={c} as="section" className={cx('flex flex-col gap-1 p-[18px]', negativo && 'border-bad-line')}>
              <span className="font-semibold">{NOME[c]}</span>
              <span className={cx('text-13 font-semibold', negativo ? 'text-bad-ink' : 'text-support')}>{negativo ? 'Repassado acima do que ficou: confira' : 'Disponível para repassar'}</span>
              <strong className="font-display text-28 font-semibold">{brl(d.disponivel)}</strong>
              <span className="text-13 text-body">
                Recebido e com o restaurante {brl(d.recebido)}, já repassado {brl(d.repassado)}.
              </span>
              {dono && (
                <Button size="sm" className="mt-1 self-start rounded-10" disabled={d.disponivel <= 0} onClick={() => setDialogo({ tipo: 'repasse', categoria: c })}>
                  Repassar
                </Button>
              )}
            </Card>
          );
        })}
      </div>
      <p className="m-0 text-13 text-support">Dinheiro ou Pix que ainda está com o entregador só entra aqui depois que ele repassa. A divisão entre a equipe é decidida por vocês.</p>

      <Card as="section" className="flex flex-col gap-1 px-5 py-[18px]">
        <h2 className="m-0 mb-1 text-16 font-semibold">Repasses feitos</h2>
        {dados.historico.length === 0 && <p className="m-0 py-3 text-center text-14 text-meta">Nenhum repasse registrado.</p>}
        {dados.historico.map((h) => (
          <div key={h.id} className="flex justify-between gap-3 border-t border-line-3 py-2.5">
            <span className="flex flex-col">
              <span className="font-semibold">
                {NOME[h.categoria]} para {h.pessoa}
              </span>
              <span className="text-13 text-meta">
                {h.quando}, {h.origem === 'caixa' ? 'do caixa' : 'de uma conta'}, por {h.autor}
              </span>
            </span>
            <strong className="font-bold whitespace-nowrap">{brl(h.valor)}</strong>
          </div>
        ))}
      </Card>

      <Card as="section" className="flex flex-col gap-1 px-5 py-[18px]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="m-0 mb-1 text-16 font-semibold">Adiantamentos em aberto</h2>
          {dono && (
            <Button size="sm" className="rounded-10" onClick={() => setDialogo({ tipo: 'adiantamento' })}>
              Novo adiantamento
            </Button>
          )}
        </div>
        {dados.adiantamentos.length === 0 && <p className="m-0 py-3 text-center text-14 text-meta">Nenhum adiantamento em aberto.</p>}
        {dados.adiantamentos.map((a) => (
          <div key={a.pessoaId} className="flex items-center justify-between gap-3 border-t border-line-3 py-2.5">
            <span className="font-semibold">{a.nome}</span>
            <span className="flex items-center gap-3">
              <strong className="font-bold whitespace-nowrap">{brl(a.saldo)}</strong>
              {dono && (
                <Button size="sm" className="rounded-10" onClick={() => setDialogo({ tipo: 'acerto', pessoaId: a.pessoaId })}>
                  Acertar
                </Button>
              )}
            </span>
          </div>
        ))}
      </Card>

      {dialogo && <Dialogo dialogo={dialogo} dados={dados} onClose={() => setDialogo(null)} onDone={fechar} />}
    </div>
  );
}

function Dialogo({
  dialogo,
  dados,
  onClose,
  onDone,
}: {
  dialogo: { tipo: 'repasse'; categoria: 'servico' | 'gorjeta' } | { tipo: 'adiantamento' } | { tipo: 'acerto'; pessoaId: string };
  dados: Repasses;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const { origens, banks } = useFinanceiro();
  const acerto = dialogo.tipo === 'acerto';
  const [pessoa, setPessoa] = useState(acerto ? dialogo.pessoaId : (dados.pessoas[0]?.id ?? ''));
  const [valor, setValor] = useState('');
  const [motivo, setMotivo] = useState('');
  const [origem, setOrigem] = useState(origens.at(-1)?.value ?? 'caixa');
  const [error, setError] = useState('');
  const titulo = dialogo.tipo === 'repasse' ? `Repassar ${NOME[dialogo.categoria].toLowerCase()}` : acerto ? 'Acertar adiantamento' : 'Novo adiantamento';
  const confirm = async () => {
    const v = parseBRL(valor);
    if (v === null || v <= 0) return setError('Informe o valor.');
    if (dialogo.tipo !== 'repasse' && !motivo.trim()) return setError('Diga o motivo.');
    try {
      if (dialogo.tipo === 'repasse') await services.financeiro.repassar({ categoria: dialogo.categoria, pessoaId: pessoa, valor: v, origem });
      else if (acerto) await services.financeiro.acertarAdiantamento({ pessoaId: pessoa, valor: v, motivo: motivo.trim() });
      else await services.financeiro.adiantar({ pessoaId: pessoa, valor: v, motivo: motivo.trim(), origem });
      toast.show({ message: `${titulo}: ${brl(v)} registrado.` });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível registrar.');
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={titulo}
      subtitle={dialogo.tipo === 'repasse' ? `Disponível: ${brl(dados[dialogo.categoria].disponivel)}. Registre depois de pagar.` : acerto ? 'Descontado no pagamento ou devolvido. Não gera folha.' : undefined}
      width={440}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => void confirm()}>
            Registrar
          </Button>
        </>
      }
    >
      {!acerto && <SelectField label="Para quem" value={pessoa} onChange={(e) => setPessoa(e.target.value)} options={dados.pessoas.map((p) => ({ value: p.id, label: p.nome }))} />}
      <MoneyField label="Valor" value={valor} placeholder="0,00" onChange={(e) => setValor(e.target.value)} error={error || undefined} />
      {!acerto && <SelectField label="Saiu de" value={origem} onChange={(e) => setOrigem(e.target.value)} options={comSelo(origens, banks)} />}
      {dialogo.tipo !== 'repasse' && <TextField label="Motivo" value={motivo} placeholder={acerto ? 'Ex.: descontado no pagamento de dezembro' : 'Ex.: farmácia'} onChange={(e) => setMotivo(e.target.value)} />}
    </Modal>
  );
}
