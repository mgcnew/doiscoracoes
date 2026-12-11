import type { Kysely } from 'kysely';
import type { Canal, Database } from '../db/schema.ts';
import { buscarConta, type RefConta } from '../pagamentos/pagamentos.ts';
import { buscarPedido, parametro } from '../pedidos/pedidos.ts';

/**
 * Cupom não fiscal do cliente (C-Q09, INT-004), montado aqui para sair igual pelo botão "Imprimir
 * cupom" e sozinho no despacho do delivery. Valores em centavos; a tela só desenha.
 */
export interface ConteudoCupom {
  restaurante: { nome: string; cnpj: string; endereco: string; telefone: string };
  /** "Pedido #1050" ou "Mesa 7". */
  titulo: string;
  /** Mesa, Balcão, Retirada ou Delivery. */
  tipo: string;
  quando: string;
  /** Só no delivery (INT-004 c). */
  cliente: { nome: string; telefone: string | null; endereco: string | null } | null;
  itens: Array<{ quantidade: number; descricao: string; observacao: string | null; total: number }>;
  /** Observação do pedido (no delivery e no balcão; na mesa, cada pedido tem a sua). */
  observacao: string | null;
  totais: Array<{ rotulo: string; valor: number }>;
  pagamentos: Array<{ rotulo: string; valor: number; troco: number }>;
  /** O que falta receber; no delivery, com o pagamento combinado e o troco a levar. */
  aReceber: { valor: number; combinado: string | null; levarTroco: number | null } | null;
}

const MEIO: Record<string, string> = { dinheiro: 'Dinheiro', pix: 'Pix', credito: 'Cartão de crédito', debito: 'Cartão de débito', vale: 'Vale-refeição' };
const TIPO: Record<Canal, string> = { salao: 'Mesa', balcao: 'Balcão', retirada: 'Retirada', delivery: 'Delivery' };

const quando = (d: Date) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }).format(d);

/** "Dinheiro na entrega, troco para 150,00" → 15000. Sem "troco", ou sem valor, devolve null. */
export function trocoPara(combinado: string | null): number | null {
  const m = combinado?.match(/troco\s*(?:para|pra|p\/)?\s*(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/i);
  if (!m?.[1]) return null;
  const n = m[1].includes(',') ? Number(m[1].replace(/\./g, '').replace(',', '.')) : /\.\d{3}$/.test(m[1]) ? Number(m[1].replace(/\./g, '')) : Number(m[1]);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}

export async function montarCupom(db: Kysely<Database>, ref: RefConta, instante = new Date()): Promise<ConteudoCupom> {
  const conta = await buscarConta(db, ref);
  const restaurante = await parametro(db, 'restaurante', { nome: '', cnpj: '', endereco: '', telefone: '' });
  // Pedido avulso: cliente, observação e pagamento combinado vêm do próprio pedido.
  const pedido = ref.tipo === 'pedido' ? await buscarPedido(db, ref.id) : null;
  const d = conta.devido;
  const pagos = conta.pagamentos.filter((p) => !p.revertido && !p.reverteId);
  const combinado = pedido?.pagamentoIntencao ?? null;
  const troco = trocoPara(combinado);
  return {
    restaurante,
    titulo: conta.titulo,
    tipo: TIPO[conta.canal],
    quando: quando(instante),
    cliente: conta.canal === 'delivery' && pedido?.clienteNome ? { nome: pedido.clienteNome, telefone: pedido.clienteTelefone, endereco: pedido.endereco } : null,
    itens: conta.itens.map((i) => ({ quantidade: i.quantidade, descricao: i.descricao, observacao: i.observacao, total: i.total })),
    observacao: pedido?.observacao ?? null,
    totais: [
      ...(conta.desconto
        ? [
            { rotulo: 'Subtotal', valor: conta.produtosBrutos },
            { rotulo: `Desconto${conta.desconto.tipo === 'percentual' ? ` (${String(conta.desconto.valor / 100).replace('.', ',')}%)` : ''}`, valor: -conta.desconto.centavos },
          ]
        : [{ rotulo: 'Subtotal', valor: d.produtos }]),
      ...(d.entrega ? [{ rotulo: 'Taxa de entrega', valor: d.entrega }] : []),
      ...(d.servico ? [{ rotulo: `Serviço (${String(conta.servico.centesimos / 100).replace('.', ',')}%)`, valor: d.servico }] : []),
      ...(d.gorjeta ? [{ rotulo: 'Gorjeta', valor: d.gorjeta }] : []),
      { rotulo: 'Total', valor: conta.total },
    ],
    pagamentos: [
      ...pagos.map((p) => ({ rotulo: MEIO[p.meio] ?? p.meio, valor: p.valor, troco: p.troco ?? 0 })),
      ...(conta.fiado > 0 ? [{ rotulo: 'Fiado (a receber)', valor: conta.fiado, troco: 0 }] : []),
    ],
    aReceber: conta.falta > 0 ? { valor: conta.falta, combinado, levarTroco: troco !== null && troco > conta.falta ? troco - conta.falta : null } : null,
  };
}

/** INT-004 (f): no despacho do delivery, o cupom vai para a fila da Celark junto com a comanda. */
export async function registrarCupom(trx: Kysely<Database>, pedidoId: string, instante = new Date()): Promise<void> {
  const conteudo = await montarCupom(trx, { tipo: 'pedido', id: pedidoId }, instante);
  await trx.insertInto('impressao').values({ pedido_id: pedidoId, tipo: 'cupom', conteudo: JSON.stringify(conteudo) }).execute();
}
