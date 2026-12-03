/**
 * Bancos para o selo das contas financeiras: sigla e cor, sem logos (são marcas dos bancos).
 * Só aparência: o banco escolhido não muda nenhuma regra.
 */
export interface Banco {
  id: string;
  nome: string;
  sigla: string;
  /** Fundo e texto do selo; o texto sempre com contraste sobre o fundo. */
  fundo: string;
  texto: string;
}

export const BANCOS: Banco[] = [
  { id: 'bb', nome: 'Banco do Brasil', sigla: 'BB', fundo: '#FCE14B', texto: '#1C3F94' },
  { id: 'bradesco', nome: 'Bradesco', sigla: 'BR', fundo: '#CC092F', texto: '#FFFFFF' },
  { id: 'btg', nome: 'BTG Pactual', sigla: 'BT', fundo: '#0B2A4A', texto: '#FFFFFF' },
  { id: 'c6', nome: 'C6 Bank', sigla: 'C6', fundo: '#242424', texto: '#FFFFFF' },
  { id: 'caixa', nome: 'Caixa Econômica', sigla: 'CX', fundo: '#005CA9', texto: '#FFFFFF' },
  { id: 'cora', nome: 'Cora', sigla: 'CO', fundo: '#CF2459', texto: '#FFFFFF' },
  { id: 'inter', nome: 'Inter', sigla: 'IN', fundo: '#C75500', texto: '#FFFFFF' },
  { id: 'itau', nome: 'Itaú', sigla: 'IT', fundo: '#EC7000', texto: '#1A2B6D' },
  { id: 'mercadopago', nome: 'Mercado Pago', sigla: 'MP', fundo: '#0077B6', texto: '#FFFFFF' },
  { id: 'nubank', nome: 'Nubank', sigla: 'NU', fundo: '#820AD1', texto: '#FFFFFF' },
  { id: 'pagbank', nome: 'PagBank', sigla: 'PB', fundo: '#0B7A53', texto: '#FFFFFF' },
  { id: 'picpay', nome: 'PicPay', sigla: 'PP', fundo: '#0B7F3D', texto: '#FFFFFF' },
  { id: 'santander', nome: 'Santander', sigla: 'SA', fundo: '#EC0000', texto: '#FFFFFF' },
  { id: 'sicoob', nome: 'Sicoob', sigla: 'SC', fundo: '#003641', texto: '#FFFFFF' },
  { id: 'sicredi', nome: 'Sicredi', sigla: 'SI', fundo: '#337A10', texto: '#FFFFFF' },
  { id: 'stone', nome: 'Stone', sigla: 'ST', fundo: '#00875A', texto: '#FFFFFF' },
];

export const bancoPorId = (id: string | null | undefined) => BANCOS.find((b) => b.id === id);

/** Sigla de uma conta sem banco escolhido: as iniciais das duas primeiras palavras ("Conta principal" → "CP"). */
export function siglaDoNome(nome: string): string {
  const palavras = nome.trim().split(/\s+/).filter((p) => p.length > 2 || /\d/.test(p));
  const base = palavras.length ? palavras : nome.trim().split(/\s+/);
  const s = base.length > 1 ? (base[0]?.[0] ?? '') + (base[1]?.[0] ?? '') : (base[0] ?? '').slice(0, 2);
  return s.toUpperCase() || '?';
}

export type TipoConta = 'banco' | 'maquininha' | 'outra';

/** O que o selo mostra: o banco (sigla e cor), um ícone pelo tipo, ou as iniciais do nome. */
export function seloDaConta(c: { nome: string; banco?: string | null; tipo?: TipoConta }):
  | { tipo: 'banco'; banco: Banco }
  | { tipo: 'icone'; icone: 'cartao' | 'dinheiro' }
  | { tipo: 'iniciais'; sigla: string } {
  const banco = bancoPorId(c.banco);
  if (banco) return { tipo: 'banco', banco };
  if (c.tipo === 'maquininha') return { tipo: 'icone', icone: 'cartao' };
  if (c.tipo === 'outra') return { tipo: 'icone', icone: 'dinheiro' };
  return { tipo: 'iniciais', sigla: siglaDoNome(c.nome) };
}
