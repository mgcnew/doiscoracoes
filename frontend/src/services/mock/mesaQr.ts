import type { MesaQrService } from '../contracts/mesaQr';
import type { AvisosDasMesas, ChamadosDaMesa } from '@/domain/mesaQr';
import { mockCardapio } from './cardapio';
import { mockPedidos } from './pedidos';

/** SIMULADO: na memória da aba. O QR da demonstração abre /mesa/demo-mesa-7, por exemplo. */
const QUANTIDADE = 12;
const codigos = new Map(Array.from({ length: QUANTIDADE }, (_, i) => [i + 1, `demo-mesa-${i + 1}`]));
let chamados: AvisosDasMesas['chamados'] = [];
const enviados = new Map<string, number>();
let seq = 0;

function mesaDo(codigo: string): number {
  const m = [...codigos].find(([, c]) => c === codigo)?.[0];
  if (!m) throw new Error('Mesa não encontrada. Escaneie o QR da mesa de novo.');
  return m;
}
const abertosDa = (mesa: number): ChamadosDaMesa => ({ garcom: chamados.some((c) => c.mesa === mesa && c.tipo === 'garcom'), conta: chamados.some((c) => c.mesa === mesa && c.tipo === 'conta') });
const daMesa = (mesa: number) => mockPedidos.snapshot().filter((o) => o.mesa === mesa && o.tipo === 'mesa' && o.stage !== 'recusado' && o.stage !== 'concluido');

function acompanhamento(numero: number) {
  const o = mockPedidos.snapshot().find((x) => x.id === numero);
  const etapa = o?.stage ?? 'aguardando';
  return { numero, etapa, situacao: etapa === 'aguardando' ? 'Esperando o restaurante confirmar' : etapa === 'recusado' ? 'Não foi aceito pelo restaurante' : 'Em preparo', total: o?.total ?? 0, modo: 'retirada' as const };
}

export const mockMesaQr: MesaQrService = {
  async abrir(codigo) {
    const mesa = mesaDo(codigo);
    const c = await mockCardapio.getCardapio();
    const pedidos = daMesa(mesa);
    const linhas = (aguardando: boolean) =>
      pedidos.filter((o) => (o.stage === 'aguardando') === aguardando).flatMap((o) => o.itens.map((i) => ({ descricao: i.nome, quantidade: i.q, total: (i.preco ?? 0) * i.q })));
    const itens = linhas(false);
    const produtos = itens.reduce((t, i) => t + i.total, 0);
    const servico = Math.round(produtos * 10) / 100;
    return {
      mesa,
      produtos: c.produtos,
      categorias: c.categorias,
      aberto: c.aberto,
      ateHora: c.ateHora,
      avisos: c.avisos ?? [],
      telefoneRestaurante: c.telefoneRestaurante,
      conta: pedidos.length ? { itens, aguardando: linhas(true), produtos, servico, servicoPercentual: 10, total: produtos + servico, pago: 0, falta: produtos + servico } : null,
      chamados: abertosDa(mesa),
      complementos: c.complementos,
    };
  },
  async pedir(codigo, p) {
    const mesa = mesaDo(codigo);
    let numero = enviados.get(p.chave);
    if (!numero) {
      const o = await mockPedidos.create({ tipo: 'mesa', mesa, origem: 'mesa', imprimirComanda: false, itens: p.itens.map((i) => ({ q: i.q, nome: i.nome, preco: i.preco, ...((i.obs?.trim() || p.observacao) && { obs: [i.obs?.trim(), p.observacao].filter(Boolean).join('; ') }) })) });
      numero = o.id;
      enviados.set(p.chave, numero);
    }
    return acompanhamento(numero);
  },
  async acompanhar(chave) {
    const numero = enviados.get(chave);
    if (!numero) throw new Error('Pedido não encontrado');
    return acompanhamento(numero);
  },
  async chamar(codigo, tipo) {
    const mesa = mesaDo(codigo);
    if (!chamados.some((c) => c.mesa === mesa && c.tipo === tipo)) chamados = [...chamados, { id: `chamado-${++seq}`, mesa, tipo, criadoEm: new Date().toISOString() }];
    return abertosDa(mesa);
  },
  async avisos() {
    const pedidos = mockPedidos
      .snapshot()
      .filter((o) => o.tipo === 'mesa' && o.stage === 'aguardando' && o.mesa)
      .map((o) => ({ id: String(o.id), numero: o.id, mesa: o.mesa ?? 0, criadoEm: new Date().toISOString(), total: o.total, observacao: null, itens: o.itens.map((i) => ({ quantidade: i.q, descricao: i.nome, observacao: i.obs ?? null })) }));
    return { chamados: [...chamados], pedidos };
  },
  async atender(id) {
    chamados = chamados.filter((c) => c.id !== id);
  },
  async codigos() {
    return [...codigos].map(([mesa, codigo]) => ({ mesa, codigo }));
  },
  async trocarCodigo(mesa) {
    const codigo = `demo-mesa-${mesa}-${++seq}`;
    codigos.set(mesa, codigo);
    return { mesa, codigo };
  },
};
