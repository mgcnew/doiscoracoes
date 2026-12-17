export type Bobina = '58' | '80';

export const modelos = { tomate: 'Tomate MTI-773', elgin: 'Elgin POSGo M10 Pro', celark: 'Celark CE-O1509R', outro: 'Outra ESC/POS' };
export type Modelo = keyof typeof modelos;
export interface Perfil {
  modelo: Modelo;
  bobina: Bobina;
  corte: boolean;
  vias: number;
  simples: boolean;
  compativel?: boolean;
  compacto: boolean;
  espacado: boolean;
}

export function perfil(modelo: Modelo): Perfil {
  const larga = modelo === 'celark';
  return { modelo, bobina: larga ? '80' : '58', corte: larga, vias: 1, simples: false, compativel: modelo === 'elgin', compacto: false, espacado: false };
}

export function perfilValido(p?: Perfil): p is Perfil {
  return !!p && Object.hasOwn(modelos, p.modelo) && ['58', '80'].includes(p.bobina)
    && [1, 2, 3].includes(p.vias) && [p.corte, p.simples, p.compacto, p.espacado].every(v => typeof v === 'boolean');
}

export const setores = { caixa: 'Caixa', cozinha: 'Impressora adicional', pizzaria: 'Portátil' };
export type Setor = keyof typeof setores;
export const idsSetores = Object.keys(setores) as Setor[];
export type Destino = Perfil & { fila: string };
export interface MapaImpressao {
  destinos: { caixa: Destino; cozinha?: Destino; pizzaria?: Destino };
  comandas: Setor;
  manual: Setor | 'escolher' | 'automatico';
}

export function mapaValido(m?: MapaImpressao): m is MapaImpressao {
  if (!m?.destinos?.caixa || !idsSetores.includes(m.comandas) || !m.destinos[m.comandas]) return false;
  if (m.manual !== 'escolher' && m.manual !== 'automatico' && !(idsSetores.includes(m.manual) && m.destinos[m.manual])) return false;
  return idsSetores.every(id => {
    const d = m.destinos[id];
    return d === undefined || (perfilValido(d) && typeof d.fila === 'string' && !!d.fila.trim());
  });
}

export function setorDoDocumento(m: MapaImpressao, comanda: boolean, automatico: boolean): Setor | 'escolher' {
  if (automatico) return 'caixa';
  if (m.manual !== 'automatico') return m.manual;
  return comanda ? m.comandas : 'caixa';
}

/** Uma opção por fila do Windows. A comanda mantém o perfil do setor sugerido. */
export function setoresPorFila(mapa: MapaImpressao): Setor[] {
  const filas = new Set<string>();
  const opcoes: Setor[] = [];
  for (const setor of [mapa.comandas, ...idsSetores]) {
    const fila = mapa.destinos[setor]?.fila.trim().toLowerCase();
    if (!fila || filas.has(fila)) continue;
    filas.add(fila);
    opcoes.push(setor);
  }
  return opcoes;
}
