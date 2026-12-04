/**
 * CLI-004: endereço em campos. O texto montado aqui é o que fica no pedido e no cadastro, e o que
 * vai para o cálculo da rota (o servidor tira o ponto de referência antes de calcular).
 */
export interface CamposEndereco {
  cep: string;
  rua: string;
  /** Número ou "S/N". */
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
  referencia: string;
}

export const ENDERECO_VAZIO: CamposEndereco = { cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '', referencia: '' };

export const soDigitosCep = (t: string) => t.replace(/\D/g, '').slice(0, 8);
export const cepFormatado = (t: string) => {
  const d = soDigitosCep(t);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};

/** "Rua Coronel Pedro, 120 - Apto 2 - Centro, Itajubá/MG, 37500-000 (Ref.: casa azul)" */
export function montarEndereco(c: CamposEndereco): string {
  const t = (s: string) => s.trim();
  const cidade = [t(c.cidade), t(c.uf)].filter(Boolean).join('/');
  const cep = soDigitosCep(c.cep).length === 8 ? cepFormatado(c.cep) : '';
  const linha = [`${t(c.rua)}, ${t(c.numero)}`, t(c.complemento), t(c.bairro)].filter(Boolean).join(' - ');
  const resto = [cidade, cep].filter(Boolean).join(', ');
  return `${linha}${resto ? `, ${resto}` : ''}${t(c.referencia) ? ` (Ref.: ${t(c.referencia)})` : ''}`;
}

/** O que falta para o endereço valer; null quando está completo. */
export function faltaNoEndereco(c: CamposEndereco): string | null {
  const cep = soDigitosCep(c.cep);
  if (cep && cep.length !== 8) return 'O CEP tem 8 números.';
  const falta = [!c.rua.trim() && 'rua', !c.numero.trim() && 'número (ou S/N)', !c.bairro.trim() && 'bairro'].filter(Boolean);
  return falta.length ? `Falta ${falta.join(', ')} no endereço.` : null;
}

/** Prévia da taxa de entrega (reais), pela mesma regra do pedido. */
export type PreviaTaxa =
  | { tipo: 'rota'; taxa: number; km: number }
  | { tipo: 'fora_da_area'; km: number }
  | { tipo: 'fora_da_cidade'; cidade: string }
  | { tipo: 'manual'; motivo: string };

/** O que dizer quando a taxa não sai pela rota, e se o motivo é obrigatório (FIN-040, INT-001, CLI-004). */
export function avisoDaTaxa(r: Exclude<PreviaTaxa, { tipo: 'rota' }>): { texto: string; exigeMotivo: boolean } {
  if (r.tipo === 'fora_da_area') return { texto: `Fica a ${r.km.toFixed(1).replace('.', ',')} km, fora da área. Para entregar assim mesmo, informe a taxa e o motivo.`, exigeMotivo: true };
  if (r.tipo === 'fora_da_cidade') return { texto: `Não entregamos em ${r.cidade}. Para entregar assim mesmo, informe a taxa e o motivo.`, exigeMotivo: true };
  return { texto: `${r.motivo}. Informe a taxa; fica marcada como manual.`, exigeMotivo: false };
}

/**
 * Lê de volta, para editar, um endereço montado por `montarEndereco`. Endereço antigo, digitado
 * livre, vai inteiro para a rua, para a pessoa arrumar.
 */
export function lerEndereco(texto: string): CamposEndereco {
  let t = texto.trim();
  let referencia = '';
  const ref = /\s*\(Ref\.:\s*([^)]*)\)\s*$/.exec(t);
  if (ref) {
    referencia = ref[1]?.trim() ?? '';
    t = t.slice(0, ref.index).trim();
  }
  const partes = t.split(' - ');
  const primeira = partes[0] ?? '';
  const virgula = primeira.lastIndexOf(', ');
  if (partes.length < 2 || virgula < 0) return { ...ENDERECO_VAZIO, rua: t, referencia };
  const fim = (partes.at(-1) ?? '').split(', ');
  const cep = fim.length > 1 && /^\d{5}-?\d{3}$/.test(fim.at(-1) ?? '') ? (fim.pop() ?? '') : '';
  const [cidade = '', uf = ''] = fim.length > 1 ? (fim.pop() ?? '').split('/') : [];
  return {
    cep: cep ? cepFormatado(cep) : '',
    rua: primeira.slice(0, virgula).trim(),
    numero: primeira.slice(virgula + 2).trim(),
    complemento: partes.slice(1, -1).join(' - ').trim(),
    bairro: fim.join(', ').trim(),
    cidade: cidade.trim(),
    uf: uf.trim(),
    referencia,
  };
}
