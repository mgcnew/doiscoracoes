import { useState } from 'react';
import { Button } from '@/components/ui';

type Props = {
  documento: string;
  imprimir: () => Promise<void | 'cancelado'>;
  finalizar: (mensagem: string) => void;
};

export function PerguntaImpressao({ documento, imprimir, finalizar }: Props) {
  const [ocupado, setOcupado] = useState(false);
  const confirmar = async () => {
    if (ocupado) return;
    setOcupado(true);
    try {
      const resposta = await imprimir();
      finalizar(resposta === 'cancelado' ? 'Impressão cancelada.' : 'Impressão solicitada. Confira a saída.');
    } catch {
      finalizar('Impressão sem confirmação. Confira a impressora antes de reimprimir.');
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="flex w-full flex-col gap-4 text-center">
      <p className="m-0 font-medium">Deseja imprimir {documento}?</p>
      <div className="flex gap-2">
        <Button className="h-12 flex-1" disabled={ocupado} onClick={() => finalizar('Sem impressão.')}>Não imprimir</Button>
        <Button className="h-12 flex-1" variant="primary" icon="imprimir" loading={ocupado} onClick={() => void confirmar()}>Imprimir</Button>
      </div>
    </div>
  );
}
