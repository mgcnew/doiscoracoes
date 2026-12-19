/**
 * Funcionários (FUN-001 a FUN-003): cadastro separado do acesso ao sistema, ficha com dados
 * pessoais e de pagamento (só proprietários), salário que vira conta a pagar e documentos.
 * Não é folha: nada de INSS, FGTS, 13º nem férias (seção 7 do Documento Mestre).
 */
import type { ProfileId } from './access';

export type Periodicidade = 'mensal' | 'quinzenal' | 'semanal' | 'diario';

export interface Pagamento {
  /** Valor de cada pagamento, em reais. */
  valor: number;
  diariaNoite?: number;
  periodicidade: Periodicidade;
  /** Mensal: [dia]; quinzenal: [dia, dia]; semanal: [dia da semana, 0 = domingo]. */
  dias: number[];
}

export interface FuncionarioResumo {
  id: string;
  nome: string;
  apelido: string | null;
  funcao: string;
  celular: string | null;
  ativo: boolean;
  /** Usa o sistema (tem perfil e PIN)? */
  acesso: boolean;
  perfil: ProfileId | null;
  /** FOT-001: foto da pessoa, quando tem. */
  foto?: string | null;
  /** "dd/mm/aaaa" ou vazio. */
  admissao: string;
  desligamento: string;
  /** Só para os proprietários (FUN-003). */
  pagamento?: Pagamento | null;
  documentos?: number;
  /** Adiantamento em aberto, em reais (FIN-011). */
  adiantamento?: number;
}

/** Ficha como a tela edita: datas "dd/mm/aaaa", textos vazios quando não há. */
export interface Ficha {
  cpf: string;
  rg: string;
  nascimento: string;
  endereco: string;
  contatoEmergencia: string;
  dadosPagamento: string;
  observacoes: string;
  admissao: string;
  pagamento: Pagamento | null;
}

export interface FichaCompleta {
  pessoa: Pick<FuncionarioResumo, 'id' | 'nome' | 'apelido' | 'funcao' | 'celular' | 'ativo' | 'acesso' | 'perfil'> & { fazEntregas?: boolean };
  ficha: Ficha;
  desligamento: { data: string; motivo: string } | null;
  contasDeSalario: Array<{ id: string; vencimento: string; descricao: string; valor: number; pago: number }>;
  adiantamentos: Array<{ id: string; tipo: 'adiantamento' | 'acerto' | 'consumo'; valor: number; motivo: string; em: string; autor: string }>;
  saldoAdiantamento: number;
}

export interface Documento {
  id: string;
  nome: string;
  tipo: string;
  tamanho: number;
  enviadoEm: string;
  enviadoPor: string;
}

export interface NovoFuncionario {
  nome: string;
  apelido?: string;
  funcao: string;
  celular?: string;
  admissao?: string;
  /** FUN-001: sem acesso, não há perfil nem PIN. */
  acesso: boolean;
  perfil?: ProfileId;
  telaInicial?: 'mesas' | 'pedidos';
}

export const FICHA_VAZIA: Ficha = { cpf: '', rg: '', nascimento: '', endereco: '', contatoEmergencia: '', dadosPagamento: '', observacoes: '', admissao: '', pagamento: null };

export const DIAS_DA_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** "R$ 1.600,00 por mês, todo dia 10"; "R$ 800,00 por quinzena, dias 5 e 20"; "R$ 300,00 por semana, toda sexta". */
export function descreverPagamento(p: Pagamento): string {
  if (p.periodicidade === 'diario' && p.diariaNoite != null) return `Almoço ${reais(p.valor)} · Noite ${reais(p.diariaNoite)}`;
  if (p.periodicidade === 'diario') return `${reais(p.valor)} por turno trabalhado`;
  if (p.periodicidade === 'mensal') return `${reais(p.valor)} por mês, todo dia ${p.dias[0]}`;
  if (p.periodicidade === 'quinzenal') return `${reais(p.valor)} por quinzena, dias ${[...p.dias].sort((a, b) => a - b).join(' e ')}`;
  const dia = DIAS_DA_SEMANA[p.dias[0] ?? 5] ?? '';
  return `${reais(p.valor)} por semana, ${dia === 'sábado' || dia === 'domingo' ? 'todo' : 'toda'} ${dia}`;
}

/** CPF com os dígitos verificadores certos (a mesma conta do backend). */
export function cpfValido(cpf: string): boolean {
  const n = cpf.replace(/\D/g, '');
  if (n.length !== 11 || /^(\d)\1{10}$/.test(n)) return false;
  const dv = (base: string, peso: number) => {
    const r = ([...base].reduce((t, d, i) => t + Number(d) * (peso - i), 0) * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(n.slice(0, 9), 10) === Number(n[9]) && dv(n.slice(0, 10), 11) === Number(n[10]);
}

/** "52998224725" → "529.982.247-25", também enquanto se digita. */
export function mascararCpf(t: string): string {
  const n = t.replace(/\D/g, '').slice(0, 11);
  return n.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
}

/** "aaaa-mm-dd" ↔ "dd/mm/aaaa". */
export const isoParaBr = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
export const brParaIso = (br: string) => (br ? `${br.slice(6, 10)}-${br.slice(3, 5)}-${br.slice(0, 2)}` : null);

export const iniciais = (nome: string) => {
  const p = nome.trim().split(/\s+/);
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? (p[p.length - 1]?.[0] ?? '') : (p[0]?.[1] ?? ''))).toUpperCase();
};
