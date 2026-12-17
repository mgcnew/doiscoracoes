import type { Conta, ContasService, PagamentoConta, RefConta } from '../contracts/contas';
import { alocarProporcional, taxaDeServico } from '@/domain/pagamento';
import { contaLinhas } from '@/domain/pedidos';
import { mockPedidos } from './pedidos';
import { mockImpressao } from './impressao';
import { PAY_LABEL } from '@/domain/pagamento';

/**
 * Conta simulada a partir dos pedidos de demonstração: produtos = total do pedido, 10% de
 * serviço na mesa. As regras de verdade (destino, caixa, idempotência) estão no backend.
 */
interface Estado {
  pagamentos: PagamentoConta[];
  devolucoes: Conta['devolucoes'];
  servicoRemovido: { por: string; motivo: string } | null;
  desconto: { tipo: 'valor' | 'percentual'; valor: number; motivo: string } | null;
  fechada: boolean;
}

const estados = new Map<number, Estado>();
let seq = 0;

function estadoDe(numero: number): Estado {
  let e = estados.get(numero);
  if (!e) {
    // Pagamento inicial do design (#1049): R$ 80,00 já pagos no Pix.
    const inicial: PagamentoConta[] =
      numero === 1049
        ? [{ id: 'p-0', meio: 'pix', destino: 'conta', valor: 8000, componentes: { produtos: 8000, entrega: 0, servico: 0, gorjeta: 0 }, troco: 0, autor: 'Rafael', hora: '20h31', lancadoDepois: false, revertido: false, reversao: false, motivo: null }]
        : [];
    e = { pagamentos: inicial, devolucoes: [], servicoRemovido: null, desconto: null, fechada: false };
    estados.set(numero, e);
  }
  return e;
}

function montar(numero: number): Conta {
  const o = mockPedidos.snapshot().find((x) => x.id === numero);
  if (!o) throw new Error('Pedido não encontrado');
  const e = estadoDe(numero);
  const produtosBrutos = Math.round(o.total * 100);
  const d = e.desconto;
  const centavos = !d ? 0 : Math.min(produtosBrutos, d.tipo === 'valor' ? d.valor : Math.floor((produtosBrutos * d.valor + 5_000) / 10_000));
  const produtos = produtosBrutos - centavos;
  const percentual = o.tipo === 'mesa' ? 10 : 0;
  const servico = e.servicoRemovido ? 0 : taxaDeServico(produtos, percentual);
  const pago = { produtos: 0, entrega: 0, servico: 0, gorjeta: 0 };
  for (const p of e.pagamentos) for (const k of Object.keys(pago) as Array<keyof typeof pago>) pago[k] += p.componentes[k];
  const total = produtos + servico + pago.gorjeta;
  const totalPago = e.pagamentos.reduce((t, p) => t + p.valor, 0);
  const devolvido = e.devolucoes.reduce((t, d) => t + d.valor, 0);
  const liquido = totalPago - total;
  return {
    ref: { tipo: o.tipo === 'mesa' ? 'comanda' : 'pedido', id: String(numero) },
    titulo: o.tipo === 'mesa' ? o.onde : `Pedido #${numero}`,
    tipo: o.tipo,
    pedidos: [numero],
    itens: contaLinhas(o).map((l) => ({ descricao: l.descricao, quantidade: 1, total: Math.round(l.valor * 100) })),
    entregador: o.entregador ?? null,
    servico: { percentual, removido: e.servicoRemovido },
    desconto: d && { ...d, centavos, por: 'Valdeci' },
    produtosBrutos,
    devido: { produtos, entrega: 0, servico, gorjeta: pago.gorjeta },
    ajusteServico: e.servicoRemovido ? Math.min(pago.servico, Math.max(0, produtos - pago.produtos)) : 0,
    total,
    totalPago,
    falta: Math.max(0, -liquido),
    aDevolver: Math.max(0, liquido - devolvido),
    pagamentos: e.pagamentos,
    devolucoes: e.devolucoes,
    fechada: e.fechada,
    prontoParaRetirar: o.tipo === 'balcao' && o.stage === 'pronto',
    retirado: o.tipo === 'balcao' && o.stage === 'concluido',
    naCozinha: false,
  };
}

const numeroDe = (ref: RefConta) => Number(ref.id);

export const mockContas: ContasService = {
  async doPedido(numero) {
    return montar(numero);
  },
  async cupom(ref) {
    const c = montar(numeroDe(ref));
    const o = mockPedidos.snapshot().find((x) => x.id === numeroDe(ref));
    const delivery = c.tipo === 'delivery';
    return {
      restaurante: await mockImpressao.restaurante(),
      titulo: c.titulo,
      tipo: c.tipo === 'mesa' ? 'Mesa' : delivery ? 'Delivery' : 'Balcão',
      quando: new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date()),
      cliente: delivery && o?.cliente ? { nome: o.cliente, telefone: o.tel ?? null, endereco: o.endereco ?? null } : null,
      itens: c.itens.map((i) => ({ quantidade: i.quantidade, descricao: i.descricao, observacao: null, total: i.total })),
      observacao: null,
      totais: [{ rotulo: 'Subtotal', valor: c.devido.produtos }, ...(c.devido.servico ? [{ rotulo: `Serviço (${c.servico.percentual}%)`, valor: c.devido.servico }] : []), { rotulo: 'Total', valor: c.total }],
      pagamentos: c.pagamentos.filter((p) => !p.revertido && !p.reversao).map((p) => ({ rotulo: PAY_LABEL[p.meio], valor: p.valor, troco: p.troco })),
      aReceber: c.falta > 0 ? { valor: c.falta, combinado: o?.pagamentoCombinado ?? null, levarTroco: null } : null,
    };
  },
  async receber(ref, p) {
    const n = numeroDe(ref);
    const e = estadoDe(n);
    if (e.pagamentos.some((x) => x.id === p.chave)) return montar(n);
    const conta = montar(n);
    if (p.valor > conta.falta) throw new Error('Valor maior que o que falta');
    const partes = alocarProporcional(p.valor, { produtos: conta.devido.produtos - pagoEm(e, 'produtos'), entrega: 0, servico: conta.devido.servico - pagoEm(e, 'servico') });
    const valor = p.valor + p.gorjeta;
    e.pagamentos.push({
      id: p.chave,
      meio: p.meio,
      destino: p.destino ?? (p.meio === 'dinheiro' ? 'caixa' : p.meio === 'pix' ? 'conta' : 'maquininha'),
      valor,
      componentes: { ...partes, gorjeta: p.gorjeta },
      troco: p.recebido ? Math.max(0, p.recebido - valor) : 0,
      autor: 'Rafael',
      hora: '20h40',
      lancadoDepois: !!p.ocorridoEm,
      revertido: false,
      reversao: false,
      motivo: null,
    });
    if (p.vendaRapida && conta.prontoParaRetirar && montar(n).falta === 0) await mockPedidos.update(n, { stage: 'concluido' });
    return montar(n);
  },
  async desfazer(id, motivo) {
    for (const [n, e] of estados) {
      const p = e.pagamentos.find((x) => x.id === id);
      if (!p) continue;
      p.revertido = true;
      const neg = { produtos: -p.componentes.produtos, entrega: -p.componentes.entrega, servico: -p.componentes.servico, gorjeta: -p.componentes.gorjeta };
      e.pagamentos.push({ ...p, id: `rev-${++seq}`, valor: -p.valor, componentes: neg, troco: 0, revertido: false, reversao: true, motivo });
      return montar(n);
    }
    throw new Error('Pagamento não encontrado');
  },
  async removerServico(ref, motivo) {
    estadoDe(numeroDe(ref)).servicoRemovido = { por: 'Rafael', motivo };
    return montar(numeroDe(ref));
  },
  async darDesconto(ref, d) {
    estadoDe(numeroDe(ref)).desconto = d;
    return montar(numeroDe(ref));
  },
  async tirarDesconto(ref) {
    estadoDe(numeroDe(ref)).desconto = null;
    return montar(numeroDe(ref));
  },
  async fechar(ref) {
    const n = numeroDe(ref);
    const conta = montar(n);
    if (conta.falta > 0) throw new Error('Ainda falta receber');
    estadoDe(n).fechada = true;
    await mockPedidos.update(n, { stage: 'concluido', pag: 'Pago' });
    return montar(n);
  },
  async pedirDevolucao(ref, d) {
    const n = numeroDe(ref);
    estadoDe(n).devolucoes.push({ id: `dev-${++seq}`, ...d, pedidoPor: 'Rafael', pendente: true });
    return montar(n);
  },
  async deixarNoFiado(ref) {
    const n = numeroDe(ref);
    const e = estadoDe(n);
    const conta = montar(n);
    // Na demonstração não há contas a receber: o fiado só quita a conta, sem aparecer nos pagamentos.
    e.pagamentos.push({ id: `fiado-${++seq}`, meio: 'dinheiro', destino: 'conta', valor: conta.falta, componentes: { produtos: conta.falta, entrega: 0, servico: 0, gorjeta: 0 }, troco: 0, autor: 'Valdeci', hora: '20h40', lancadoDepois: false, revertido: false, reversao: true, motivo: 'Fiado' });
    if (conta.ref.tipo === 'comanda') e.fechada = true;
    return montar(n);
  },
  async confirmarDevolucao(id) {
    for (const [n, e] of estados) {
      const d = e.devolucoes.find((x) => x.id === id);
      if (d) {
        d.pendente = false;
        return montar(n);
      }
    }
    throw new Error('Devolução não encontrada');
  },
};

const pagoEm = (e: Estado, k: 'produtos' | 'servico') => e.pagamentos.reduce((t, p) => t + p.componentes[k], 0);
