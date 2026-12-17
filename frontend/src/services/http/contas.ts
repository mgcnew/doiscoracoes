import type { Conta, ContasService, RefConta } from '../contracts/contas';
import type { PayMethod } from '@/domain/pagamento';
import type { Cupom } from '@/domain/impressao';
import { api } from './client';

/** Conta como o backend devolve (`backend/src/pagamentos`). Valores em centavos. */
interface ContaApi {
  ref: RefConta;
  titulo: string;
  canal: 'salao' | 'balcao' | 'retirada' | 'delivery';
  pedidos: Array<{ numero: number; etapa: string }>;
  itens: Array<{ descricao: string; quantidade: number; total: number }>;
  entregador: { nome: string } | null;
  servico: { centesimos: number; removido: { por: string | null; motivo: string } | null };
  desconto: Conta['desconto'];
  produtosBrutos: number;
  devido: Conta['devido'];
  ajusteServico: number;
  total: number;
  totalPago: number;
  falta: number;
  aDevolver: number;
  pagamentos: Array<Omit<Conta['pagamentos'][number], 'hora' | 'reversao'> & { ocorridoEm: string; reverteId: string | null }>;
  devolucoes: Array<{ id: string; valor: number; meio: PayMethod; motivo: string; pedidoPor: string; confirmadoEm: string | null }>;
  fechadaEm: string | null;
}

const hora = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(':', 'h');

function paraConta(c: ContaApi): Conta {
  return {
    ref: c.ref,
    titulo: c.titulo,
    tipo: c.canal === 'salao' ? 'mesa' : c.canal === 'delivery' ? 'delivery' : 'balcao',
    pedidos: c.pedidos.map((p) => p.numero),
    itens: c.itens,
    entregador: c.entregador?.nome ?? null,
    servico: { percentual: c.servico.centesimos / 100, removido: c.servico.removido },
    desconto: c.desconto && { tipo: c.desconto.tipo, valor: c.desconto.valor, centavos: c.desconto.centavos, motivo: c.desconto.motivo, por: c.desconto.por },
    produtosBrutos: c.produtosBrutos,
    devido: c.devido,
    ajusteServico: c.ajusteServico,
    total: c.total,
    totalPago: c.totalPago,
    falta: c.falta,
    aDevolver: c.aDevolver,
    pagamentos: c.pagamentos.map(({ ocorridoEm, reverteId, ...p }) => ({ ...p, hora: hora(ocorridoEm), reversao: !!reverteId })),
    devolucoes: c.devolucoes.map(({ confirmadoEm, ...d }) => ({ ...d, pendente: !confirmadoEm })),
    fechada: !!c.fechadaEm,
    retirado: c.canal === 'balcao' && c.pedidos[0]?.etapa === 'concluido',
    prontoParaRetirar: (c.canal === 'balcao' || c.canal === 'retirada') && c.pedidos[0]?.etapa === 'pronto',
    naCozinha: c.pedidos.some((p) => p.etapa === 'aguardando' || p.etapa === 'preparo'),
  };
}

const base = (ref: RefConta) => `/contas/${ref.tipo}/${ref.id}`;

export const httpContas: ContasService = {
  doPedido: async (numero) => paraConta(await api<ContaApi>('GET', `/contas/por-pedido/${numero}`)),
  cupom: async (ref) => (await api<{ cupom: Cupom }>('GET', `${base(ref)}/cupom`)).cupom,
  receber: async (ref, p) => paraConta(await api<ContaApi>('POST', `${base(ref)}/pagamentos`, p)),
  desfazer: async (id, motivo) => paraConta(await api<ContaApi>('POST', `/pagamentos/${id}/reverter`, { motivo })),
  removerServico: async (ref, motivo) => paraConta(await api<ContaApi>('POST', `${base(ref)}/remover-servico`, { motivo })),
  darDesconto: async (ref, d) => paraConta(await api<ContaApi>('PUT', `${base(ref)}/desconto`, d)),
  tirarDesconto: async (ref) => paraConta(await api<ContaApi>('DELETE', `${base(ref)}/desconto`)),
  fechar: async (ref) => paraConta(await api<ContaApi>('POST', `/contas/comanda/${ref.id}/fechar`)),
  pedirDevolucao: async (ref, d) => paraConta(await api<ContaApi>('POST', `${base(ref)}/devolucoes`, d)),
  confirmarDevolucao: async (id) => paraConta(await api<ContaApi>('POST', `/devolucoes/${id}/confirmar`)),
  deixarNoFiado: async (ref, f) =>
    paraConta(await api<ContaApi>('POST', `${base(ref)}/fiado`, { clienteId: f.clienteId, vencimento: f.vencimento || null, excecao: f.excecao || null })),
};
