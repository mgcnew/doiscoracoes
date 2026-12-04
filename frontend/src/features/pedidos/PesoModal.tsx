import { useState } from 'react';
import { Button, Modal, TextField } from '@/components/ui';
import { brl } from '@/lib/format';
import { gramasDigitadas, pesoNoCampo, textoKg, valorDoPeso } from '@/domain/peso';

/**
 * Comida por peso: quem pesou digita o peso que a balança mostra (a tara do prato é da balança).
 * Cada pesagem entra como um item; não vai para a cozinha.
 */
export function PesoModal({ nome, precoKg, onClose, onConfirm }: { nome: string; precoKg: number; onClose: () => void; onConfirm: (gramas: number) => void }) {
  // A vírgula entra sozinha: digitar 5, 3 e 2 mostra 0,532.
  const [gramas, setGramas] = useState(0);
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
        value={pesoNoCampo(gramas)}
        inputMode="numeric"
        placeholder="0,000"
        autoFocus
        onChange={(e) => setGramas(gramasDigitadas(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && gramas) onConfirm(gramas);
        }}
        hint="Digite só os números que a balança mostra, já sem o prato: a vírgula entra sozinha."
        className="h-14 text-center text-26 font-semibold tabular-nums"
      />
    </Modal>
  );
}
