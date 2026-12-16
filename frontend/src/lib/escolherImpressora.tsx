import { createRoot } from 'react-dom/client';
import { EscolherImpressora } from '../components/layout/EscolherImpressora';
import type { MapaImpressao, Setor } from './perfisImpressao';

export function escolherImpressora(mapa: MapaImpressao, titulo: string, sugerido: Setor, opcoes?: Setor[]) {
  type Escolha = { setor: Setor; lembrar: boolean } | null;
  return new Promise<Escolha>(resolve => {
    const raiz = createRoot(document.createElement('div'));
    const concluir = (v: Escolha) => { raiz.unmount(); resolve(v); };
    raiz.render(<EscolherImpressora {...{ mapa, titulo, sugerido, opcoes, concluir }} />);
  });
}
