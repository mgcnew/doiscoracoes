import type { CaixaService, CaixaState } from '../contracts/caixa';
import { CAIXA_HISTORICO, CAIXA_MOVES, CAIXA_OUTROS, CAIXA_SUGESTOES, CAIXA_TURNO, CATEGORIAS_DESPESA } from '@/mocks/caixa';
import { createStore } from './store';

const info: CaixaState['info'] = { turno: CAIXA_TURNO, outrasFormas: CAIXA_OUTROS, historico: CAIXA_HISTORICO, categoriasDespesa: CATEGORIAS_DESPESA, sugestoes: CAIXA_SUGESTOES };
const store = createStore<CaixaState>({ step: 'turno', moves: structuredClone(CAIXA_MOVES), info });

export const mockCaixa: CaixaService = {
  snapshot: () => store.get(),
  subscribe: (l) => store.subscribe(l),
  async abrir(fundo) {
    store.set((s) => ({ ...s, step: 'turno', fechamento: undefined, moves: [{ hora: '17h48', kind: 'abertura', desc: 'Conferido por Rafael', valor: fundo }, ...structuredClone(CAIXA_MOVES).slice(1)] }));
  },
  async registrar(move) {
    const desc = move.categoria ? `${move.desc}, ${move.categoria.toLowerCase()}` : move.desc;
    store.set((s) => ({ ...s, moves: [...s.moves, { ...move, desc }] }));
    return null;
  },
  // Igual à API: desfazer lança o movimento oposto, sem apagar o original (invariante 9).
  async desfazerUltimo() {
    store.set((s) => {
      const i = s.moves.findLastIndex((m) => m.kind !== 'abertura' && m.kind !== 'reversao' && !m.revertido);
      const alvo = s.moves[i];
      if (!alvo) return s;
      const moves = s.moves.map((m, j) => (j === i ? { ...m, revertido: true } : m));
      return { ...s, moves: [...moves, { hora: alvo.hora, kind: 'reversao', desc: `Desfeito: ${alvo.desc}`, valor: -alvo.valor }] };
    });
  },
  irParaConferencia: () => store.set((s) => ({ ...s, step: 'fechar' })),
  voltarAoTurno: () => store.set((s) => ({ ...s, step: 'turno' })),
  async fechar(f) {
    const registro = f.motivo === null ? 'Conferiu' : f.motivo === 'sei' ? `Justificada: ${f.justificativa}` : 'Motivo desconhecido, ciência confirmada';
    store.set((s) => ({ ...s, step: 'fechado', fechamento: { encontrado: f.encontrado, registro, sangria: f.sangria?.valor ?? 0 } }));
  },
  novoTurno: () => store.set((s) => ({ step: 'abrir', moves: [], info: s.info })),
  // Demonstração: quem entra é proprietário e vê tudo; a conferência só guarda as contagens.
  async conferir(encontrado) {
    store.set((s) => {
      const c = s.conferencia ?? { asCegas: false, esperado: null, contagens: 0, primeira: null, ultima: null };
      if (c.contagens >= 2) throw new Error('Você já contou de novo uma vez: feche com essa contagem.');
      return { ...s, conferencia: { ...c, contagens: c.contagens + 1, primeira: c.primeira ?? encontrado, ultima: encontrado } };
    });
  },
  async devolucoesPendentes() {
    return [{ id: 'dev-1', valor: 12, meio: 'dinheiro', motivo: 'Refrigerante cancelado depois de pago', conta: 'Pedido #1046', numero: 1046, quando: '20h15', pedidaPor: 'Camila' }];
  },
};
