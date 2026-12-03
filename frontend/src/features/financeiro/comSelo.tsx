import type { TipoConta } from '@/domain/bancos';
import { SeloConta } from './SeloConta';

/**
 * Acrescenta o selo às opções de conta de uma lista suspensa ("Pago com", "Saiu de"...).
 * "caixa" é o dinheiro do caixa; o resto são contas financeiras.
 */
export function comSelo(opcoes: Array<{ value: string; label: string }>, contas: Array<{ id: string; nome: string; banco?: string | null; tipo?: TipoConta }>) {
  return opcoes.map((o) => {
    const conta = contas.find((c) => c.id === o.value);
    const selo = conta ?? { nome: o.label, tipo: o.value === 'caixa' ? ('outra' as const) : undefined };
    return { ...o, icone: <SeloConta conta={selo} tamanho={26} /> };
  });
}
