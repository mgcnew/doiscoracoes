import { useState } from 'react';
import { Avatar, Button, Checkbox, Chips, Modal, MoneyField, TextField } from '@/components/ui';
import { brlCentavos, brlInput, parseBRL } from '@/lib/format';
import { cx } from '@/lib/cx';
import { iniciais } from '@/domain/entregas';

const centavos = (t: string) => Math.round((parseBRL(t) ?? 0) * 100);

const MOTIVOS_VOLTOU = ['Cliente não encontrado', 'Cliente não atendeu', 'Cliente recusou', 'Endereço errado'] as const;
const MOTIVOS_TROCA = ['Moto quebrou', 'Pneu furou', 'Acidente'] as const;

/** Um motivo da lista ou "Outro", digitado. */
function Motivo({ opcoes, valor, onValor }: { opcoes: readonly string[]; valor: { escolha: string; texto: string }; onValor: (v: { escolha: string; texto: string }) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-14 font-semibold">Motivo</span>
      <Chips label="Motivo" value={valor.escolha} onChange={(escolha) => onValor({ ...valor, escolha })} options={[...opcoes, 'Outro'].map((o) => ({ value: o, label: o }))} />
      {valor.escolha === 'Outro' && <TextField label="Qual motivo" value={valor.texto} onChange={(e) => onValor({ ...valor, texto: e.target.value })} />}
    </div>
  );
}

const motivoDe = (v: { escolha: string; texto: string }) => (v.escolha === 'Outro' ? v.texto.trim() : v.escolha);

/**
 * ENT-003 (FIN-041, FIN-042): o pedido voltou sem ser entregue. Volta para Pronto, à espera de nova
 * saída, retirada ou cancelamento. Quem registra decide quanto o entregador recebe pela viagem
 * (vem com a taxa da entrega; pode mudar ou zerar), que entra no acerto dele.
 */
export function VoltouModal({ numero, entregador, sugestao, onClose, onConfirm }: { numero: number; entregador?: string; sugestao: number; onClose: () => void; onConfirm: (d: { motivo: string; pagarAoEntregador: number }) => Promise<unknown> }) {
  const [motivo, setMotivo] = useState({ escolha: MOTIVOS_VOLTOU[0] as string, texto: '' });
  const [pagar, setPagar] = useState(brlInput(sugestao / 100));
  const [enviando, setEnviando] = useState(false);
  const m = motivoDe(motivo);
  return (
    <Modal
      open
      onClose={onClose}
      title={`Pedido #${numero} voltou sem entregar`}
      subtitle="Ele volta para Pronto: dá para sair de novo, o cliente retirar ou cancelar."
      width={480}
      footer={
        <Button
          variant="primary"
          className="h-12 w-full"
          disabled={!m || enviando}
          onClick={() => {
            setEnviando(true);
            void onConfirm({ motivo: m, pagarAoEntregador: centavos(pagar) }).finally(() => setEnviando(false));
          }}
        >
          {m ? 'Registrar a volta' : 'Informe o motivo'}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <Motivo opcoes={MOTIVOS_VOLTOU} valor={motivo} onValor={setMotivo} />
        <MoneyField
          label={entregador ? `${entregador} recebe pela viagem` : 'O entregador recebe pela viagem'}
          value={pagar}
          onChange={(e) => setPagar(e.target.value)}
          hint="Vem com a taxa da entrega. Pode mudar ou deixar 0,00; entra no acerto dele."
        />
      </div>
    </Modal>
  );
}

/**
 * ENT-003: outro entregador assume a entrega na rua (moto quebrou). O pedido continua Em entrega; a
 * taxa fica com quem entregar, e o primeiro recebe o que for decidido aqui (pode ser 0,00).
 */
export function TrocarEntregadorModal({
  numero,
  atual,
  entregadores,
  onClose,
  onConfirm,
}: {
  numero: number;
  atual?: { id: string; nome: string };
  entregadores: Array<{ id: string; nome: string; foto?: string | null }>;
  onClose: () => void;
  onConfirm: (d: { entregadorId: string; motivo: string; pagarAoAnterior: number }) => Promise<unknown>;
}) {
  const outros = entregadores.filter((e) => e.id !== atual?.id);
  const [novo, setNovo] = useState(outros[0]?.id ?? '');
  const [motivo, setMotivo] = useState({ escolha: MOTIVOS_TROCA[0] as string, texto: '' });
  const [pagar, setPagar] = useState('0,00');
  const [enviando, setEnviando] = useState(false);
  const m = motivoDe(motivo);
  const escolhido = outros.find((e) => e.id === novo);
  return (
    <Modal
      open
      onClose={onClose}
      title={`Trocar o entregador do pedido #${numero}`}
      subtitle={atual ? `Hoje com ${atual.nome}. O pedido continua na rua.` : 'O pedido continua na rua.'}
      width={480}
      footer={
        <Button
          variant="primary"
          className="h-12 w-full"
          disabled={!escolhido || !m || enviando}
          onClick={() => {
            if (!escolhido) return;
            setEnviando(true);
            void onConfirm({ entregadorId: escolhido.id, motivo: m, pagarAoAnterior: centavos(pagar) }).finally(() => setEnviando(false));
          }}
        >
          {!escolhido ? 'Escolha quem assume' : !m ? 'Informe o motivo' : `Passar para ${escolhido.nome}`}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        {outros.length === 0 ? (
          <p className="m-0 text-body">Não há outro entregador ativo.</p>
        ) : (
          <div role="radiogroup" aria-label="Quem assume a entrega" className="flex flex-wrap gap-2">
            {outros.map((r) => {
              const on = novo === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setNovo(r.id)}
                  className={cx('flex h-11 items-center gap-2 rounded-full border py-1 pr-3.5 pl-1 text-14', on ? 'border-wine bg-wine-50 font-semibold text-wine' : 'border-line bg-surface text-ink hover:bg-hover')}
                >
                  <Avatar initials={iniciais(r.nome)} foto={r.foto ?? undefined} tone={on ? 'wine' : 'neutral'} size={32} />
                  {r.nome}
                </button>
              );
            })}
          </div>
        )}
        <Motivo opcoes={MOTIVOS_TROCA} valor={motivo} onValor={setMotivo} />
        <MoneyField
          label={atual ? `${atual.nome} recebe pela viagem` : 'O primeiro entregador recebe pela viagem'}
          value={pagar}
          onChange={(e) => setPagar(e.target.value)}
          hint="A taxa da entrega fica com quem entregar. Aqui, o que o primeiro recebe (pode ser 0,00); entra no acerto dele."
        />
      </div>
    </Modal>
  );
}

/**
 * ENT-003: na nova saída depois de uma tentativa, cobrar de novo a taxa do cliente (padrão: não).
 * Devolve o valor em centavos, ou 0 quando não cobra.
 */
export function CobrarNovaTaxa({ sugestao, onChange }: { sugestao: number; onChange: (centavos: number) => void }) {
  const [cobrar, setCobrar] = useState(false);
  const [texto, setTexto] = useState(brlInput(sugestao / 100));
  return (
    <div className="flex flex-col gap-2 rounded-12 bg-warn-surface p-3">
      <span className="text-13 text-warn-ink">Este pedido já saiu uma vez e voltou sem entregar.</span>
      <Checkbox
        checked={cobrar}
        onChange={(on) => {
          setCobrar(on);
          onChange(on ? centavos(texto) : 0);
        }}
      >
        Cobrar nova taxa de entrega do cliente
      </Checkbox>
      {cobrar && (
        <MoneyField
          label="Nova taxa"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            onChange(centavos(e.target.value));
          }}
          hint={`Soma na conta do pedido. O entregador recebe ${brlCentavos(sugestao)} pela entrega, como sempre.`}
        />
      )}
    </div>
  );
}
