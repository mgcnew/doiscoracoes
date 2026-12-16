import { useState } from 'react';
import { Button, Checkbox, Modal } from '@/components/ui';
import { idsSetores, modelos, setores, type MapaImpressao, type Setor } from '@/lib/perfisImpressao';

type Escolha = { setor: Setor; lembrar: boolean } | null;

export function EscolherImpressora({ mapa, titulo, sugerido, opcoes, concluir }: {
  mapa: MapaImpressao; titulo: string; sugerido: Setor; opcoes?: Setor[]; concluir: (v: Escolha) => void;
}) {
  const [setor, selecionar] = useState(sugerido);
  const [lembrar, salvar] = useState(false);
  return <Modal open onClose={() => concluir(null)} title="Onde imprimir?" subtitle={titulo}
    footer={<>
      <Button variant="quiet" onClick={() => concluir(null)}>Cancelar</Button>
      <Button icon="imprimir" onClick={() => concluir({ setor, lembrar })}>Imprimir</Button>
    </>}>
    <div className="flex flex-col gap-3">
      {(opcoes ?? idsSetores).map(id => {
        const d = mapa.destinos[id];
        if (!d) return null;
        return <label key={id} className={'flex cursor-pointer items-center gap-3 rounded-12 border p-3 ' +
          (id === setor ? 'border-wine bg-wine-50' : 'border-line')}>
          <input type="radio" name="destino" checked={id === setor} onChange={() => selecionar(id)} />
          <span className="flex min-w-0 flex-col gap-1">
            <strong>{setores[id]}</strong>
            <span className="text-13 text-body [overflow-wrap:anywhere]">{modelos[d.modelo]} · {d.bobina} mm · {d.fila} · {d.vias === 1 ? '1 via' : d.vias + ' vias'}</span>
          </span>
        </label>;
      })}
      {!opcoes && <Checkbox checked={lembrar} onChange={salvar}>Usar sempre para impressões manuais neste aparelho</Checkbox>}
    </div>
  </Modal>;
}
