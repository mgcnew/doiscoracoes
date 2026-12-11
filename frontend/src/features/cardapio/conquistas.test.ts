import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Acompanhamento } from '@/domain/cardapio';
import { SEM_FIDELIDADE, type Fidelidade } from '@/domain/fidelidade';
import { conquistasDoPedidoNovas, novasConquistas, perdaDoPedido } from './conquistas';

beforeEach(() => {
  const dados = new Map<string, string>();
  vi.stubGlobal('window', { localStorage: { getItem: (k: string) => dados.get(k) ?? null, setItem: (k: string, v: string) => dados.set(k, v) } });
});

const pedido = (etapa: string, conquistas: Acompanhamento['conquistas']): Acompanhamento => ({ numero: 1060, etapa, situacao: '', total: 60, modo: 'delivery', conquistas });

describe('adesivo ao fazer o pedido (FID-004)', () => {
  it('comemora uma vez na tela do pedido, e o álbum não comemora de novo', () => {
    const feito = pedido('aguardando', { adesivo: { id: 'cogumelo' }, trofeus: ['primeira-fatia'] });
    expect(conquistasDoPedidoNovas(feito, null).map((c) => c.chave)).toEqual(['a:1060', 't:primeira-fatia']);
    expect(conquistasDoPedidoNovas(feito, null)).toEqual([]);
    const album: Fidelidade = { ...SEM_FIDELIDADE, nome: 'Luciana', adesivos: [{ id: 'cogumelo', pedido: 1060, em: '' }], trofeus: [{ id: 'primeira-fatia', progresso: 1, meta: 1, conquistado: true }] };
    expect(novasConquistas(album)).toEqual([]);
  });

  it('repetida quando o álbum já tem o mesmo adesivo', () => {
    const album = { ...SEM_FIDELIDADE, nome: 'Luciana', adesivos: [{ id: 'cogumelo', pedido: 1001, em: '' }] };
    expect(conquistasDoPedidoNovas(pedido('aguardando', { adesivo: { id: 'cogumelo' }, trofeus: [] }), album)[0]?.vezes).toBe(2);
  });

  it('cancelado, recusado ou abaixo de R$ 40 avisa a perda uma vez', () => {
    conquistasDoPedidoNovas(pedido('aguardando', { adesivo: { id: 'cogumelo' }, trofeus: [] }), null);
    expect(perdaDoPedido(pedido('preparo', { adesivo: { id: 'cogumelo' }, trofeus: [] }))).toBeNull();
    expect(perdaDoPedido(pedido('cancelado', { adesivo: null, trofeus: [] }))).toEqual({ numero: 1060, adesivo: 'cogumelo', motivo: 'cancelado' });
    expect(perdaDoPedido(pedido('cancelado', { adesivo: null, trofeus: [] }))).toBeNull();
  });

  it('itens cancelados abaixo de R$ 40: perde, com o motivo', () => {
    conquistasDoPedidoNovas(pedido('aguardando', { adesivo: { id: 'tomate' }, trofeus: [] }), null);
    expect(perdaDoPedido(pedido('preparo', { adesivo: null, trofeus: [] }))?.motivo).toBe('abaixo');
  });

  it('pedido que não foi comemorado aqui não avisa perda', () => {
    expect(perdaDoPedido(pedido('recusado', { adesivo: null, trofeus: [] }))).toBeNull();
  });
});
