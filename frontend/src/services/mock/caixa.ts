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
    store.set((s) => ({ ...s, moves: [...s.moves, move] }));
  },
  async desfazerUltimo() {
    store.set((s) => ({ ...s, moves: s.moves.slice(0, -1) }));
  },
  irParaConferencia: () => store.set((s) => ({ ...s, step: 'fechar' })),
  voltarAoTurno: () => store.set((s) => ({ ...s, step: 'turno' })),
  async fechar(encontrado, registro) {
    store.set((s) => ({ ...s, step: 'fechado', fechamento: { encontrado, registro } }));
  },
  novoTurno: () => store.set((s) => ({ step: 'abrir', moves: [], info: s.info })),
};
