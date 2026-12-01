/** Produtos do cardápio e promoções (tela de administração). */

export type ProdCat = 'G' | 'M' | 'B' | 'R';
export type Turno = 'almoco' | 'noite';

export interface AdminProduct {
  id: string;
  cat: ProdCat;
  nome: string;
  desc: string;
  preco: number;
  hora: Turno[];
  stock: string;
  on: boolean;
  low?: boolean;
  auto?: boolean;
}

export interface ProdCatInfo {
  id: ProdCat;
  label: string;
}

export type PromoStatus = 'ativa' | 'pausada' | 'encerrada' | 'agendada' | 'rascunho';

export interface Promo {
  id: string;
  nome: string;
  desc: string;
  datas: string;
  st: PromoStatus;
}
