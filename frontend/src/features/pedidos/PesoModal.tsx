import { useState } from 'react';
import { Button, Modal, TextField } from '@/components/ui';
import { brl } from '@/lib/format';
import { gramasDe, textoKg, valorDoPeso } from '@/domain/peso';

/**
 * Comida por peso: quem pesou digita o peso que a balança mostra (a tara do prato é da balança).
 * Cada pesagem entra como um item; não vai para a cozinha.
 */
export function PesoModal({ nome, precoKg, onClose, onConfirm }: { nome: string; precoKg: number; onClose: () => void; onConfirm: (gramas: number) => void }) {
  const [texto, setTexto] = useState('');
  const gramas = gramasDe(texto);
  return (
    <Modal
      open
      onClose={onClose}
      variant="sheet"
      width={420}
      title={nome}
      subtitle={`${brl(precoKg)} o quilo`}
      footer={
        <Button variant="primary" size="lg" block disabled={!gramas} onClick={() => gramas && onConfirm(gramas)}>
          {gramas ? `Adicionar ${textoKg(gramas)}, ${brl(valorDoPeso(precoKg, gramas))}` : 'Informe o peso'}
        </Button>
      }
    >
      <TextField
        label="Peso na balança (kg)"
        value={texto}
        inputMode="decimal"
        placeholder="0,532"
        autoFocus
        onChange={(e) => setTexto(e.target.value)}
        hint={texto && !gramas ? 'Use quilos com vírgula, como 0,532 para 532 g.' : 'O peso que a balança mostra, já sem o prato.'}
        className="h-14 text-center text-26 font-semibold tabular-nums"
      />
    </Modal>
  );
}
