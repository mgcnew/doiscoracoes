/** Funcionários: vales, consumos cobrados e descontos (não é folha de pagamento). */

export type StaffMoveKind = 'vale' | 'consumo' | 'desconto';

export interface StaffMove {
  data: string;
  mes: 'nov' | 'out' | 'set';
  kind: StaffMoveKind;
  desc: string;
  /** Positivo = deve ao restaurante; negativo = desconto já feito. */
  valor: number;
}

export interface Employee {
  id: string;
  nome: string;
  ini: string;
  funcao: string;
  desde: string;
  movs: StaffMove[];
}

const c = (v: number) => Math.round(v * 100);
const sum = (l: StaffMove[]) => l.reduce((t, m) => t + c(m.valor), 0) / 100;

export const saldoPendente = (movs: StaffMove[]) => sum(movs);
export const totalPorTipo = (movs: StaffMove[], k: StaffMoveKind) => sum(movs.filter((m) => m.kind === k));

/** Desconto autorizado nunca passa do saldo; o resto fica para o próximo período. */
export function aplicarDesconto(saldo: number, desconto: number) {
  const d = Math.max(0, Math.min(desconto, saldo));
  return { desconto: d, resto: (c(saldo) - c(d)) / 100 };
}
