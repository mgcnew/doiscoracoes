import { useState } from 'react';
import { Button, Modal, MoneyField, Segmented, TextField } from '@/components/ui';
import type { Conta, DescontoConta } from '@/services/contracts/contas';
import { brlCentavos, brlInput, parseBRL } from '@/lib/format';

/**
 * PRC-005: desconto na conta toda, em R$ ou %, sobre os produtos (depois das promoções), com
 * motivo. Dar de novo troca o anterior; a taxa de serviço é recalculada no servidor.
 */
export function DescontoContaModal({
  open,
  conta,
  onClose,
  onConfirm,
  onTirar,
}: {
  open: boolean;
  conta: Conta;
  onClose: () => void;
  onConfirm: (d: { tipo: DescontoConta['tipo']; valor: number; motivo: string }) => Promise<unknown>;
  onTirar: () => Promise<unknown>;
}) {
  const atual = conta.desconto;
  const [tipo, setTipo] = useState<DescontoConta['tipo']>(atual?.tipo ?? 'valor');
  const [texto, setTexto] = useState(atual ? (atual.tipo === 'valor' ? brlInput(atual.valor / 100) : String(atual.valor / 100).replace('.', ',')) : '');
  const [motivo, setMotivo] = useState(atual?.motivo ?? '');
  const [enviando, setEnviando] = useState(false);

  const valor = tipo === 'valor' ? Math.round((parseBRL(texto) ?? 0) * 100) : Math.round(Number(texto.replace(',', '.') || 0) * 100);
  const centavos = tipo === 'valor' ? valor : Math.floor((conta.produtosBrutos * valor + 5_000) / 10_000);
  const bloqueio =
    !Number.isFinite(valor) || valor <= 0 ? 'Informe o desconto'
    : tipo === 'percentual' && valor > 10_000 ? 'O desconto vai até 100%'
    : tipo === 'valor' && valor > conta.produtosBrutos ? `O desconto passa dos produtos (${brlCentavos(conta.produtosBrutos)})`
    : !motivo.trim() ? 'Informe o motivo'
    : null;

  const enviar = async (f: () => Promise<unknown>) => {
    setEnviando(true);
    try {
      await f();
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={atual ? 'Trocar o desconto da conta' : 'Desconto na conta'}
      footer={
        <div className="flex flex-col gap-2">
          <Button variant="primary" className="h-12 w-full" disabled={!!bloqueio || enviando} onClick={() => void enviar(() => onConfirm({ tipo, valor, motivo: motivo.trim() }))}>
            {bloqueio ?? `Dar ${brlCentavos(Math.min(centavos, conta.produtosBrutos))} de desconto`}
          </Button>
          {atual && (
            <Button className="h-12 w-full" disabled={enviando} onClick={() => void enviar(onTirar)}>
              Tirar o desconto
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="m-0 text-body">
          Sobre os produtos ({brlCentavos(conta.produtosBrutos)}).
          {conta.servico.percentual > 0 && !conta.servico.removido && ' A taxa de serviço é recalculada.'}
          {conta.ref.tipo === 'comanda' && ' Em %, vale também para o que for lançado depois.'}
          {conta.totalPago > 0 && ' O que já foi pago acima do novo total fica a devolver.'}
        </p>
        <div className="flex items-end gap-2">
          <Segmented
            label="Tipo de desconto"
            value={tipo}
            onChange={(t) => {
              setTipo(t);
              setTexto('');
            }}
            options={[
              { value: 'valor', label: 'R$' },
              { value: 'percentual', label: '%' },
            ]}
          />
          {tipo === 'valor' ? (
            <MoneyField label="Valor" value={texto} onChange={(e) => setTexto(e.target.value)} wrapperClassName="flex-1" />
          ) : (
            <TextField label="Percentual" value={texto} inputMode="decimal" placeholder="Ex.: 10" onChange={(e) => setTexto(e.target.value)} wrapperClassName="flex-1" />
          )}
        </div>
        <TextField label="Motivo" value={motivo} placeholder="Fica registrado" onChange={(e) => setMotivo(e.target.value)} />
      </div>
    </Modal>
  );
}
