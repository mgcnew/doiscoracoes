import type { EntregasService, EntregasState } from '../contracts/entregas';
import { dinheiroDoCliente } from '@/domain/entregas';
import { ACERTOS_ANTERIORES, DELIVERIES, MARCOS, RIDERS } from '@/mocks/entregas';
import { createStore } from './store';
import { mockCaixa } from './caixa';

const store = createStore<EntregasState>({ deliveries: structuredClone(DELIVERIES), acertados: {}, riders: RIDERS, acertosAnteriores: ACERTOS_ANTERIORES });
const patch = (id: number, p: Partial<EntregasState['deliveries'][number]>) =>
  store.set((s) => ({ ...s, deliveries: s.deliveries.map((d) => (d.id === id ? { ...d, ...p } : d)) }));

export const mockEntregas: EntregasService = {
  snapshot: () => store.get(),
  subscribe: (l) => store.subscribe(l),
  // No protótipo, qualquer entregador sem entregas próprias vê as de Marcos.
  riderDoUsuario: (userId) => store.get().riders.find((r) => r.id === userId) ?? MARCOS,
  async enviar(id, riderId) {
    patch(id, { status: 'rua', rider: riderId, hora: 'saiu 20h41' });
  },
  async marcarEntregue(id) {
    patch(id, { status: 'entregue', hora: 'entregue 20h41' });
  },
  async receberDinheiro(riderId) {
    const back = store.get().deliveries.filter((d) => d.rider === riderId && d.status === 'entregue');
    const total = back.reduce((t, d) => t + dinheiroDoCliente(d), 0);
    store.set((s) => ({ ...s, deliveries: s.deliveries.map((d) => (d.rider === riderId && d.status === 'entregue' ? { ...d, status: 'devolvido' } : d)) }));
    if (total > 0) {
      // O valor entra no caixa do turno (simulado).
      await mockCaixa.registrar({ hora: '20h41', kind: 'devolucao', desc: `${riderId[0]?.toUpperCase()}${riderId.slice(1)}, ${back.map((d) => '#' + d.id).join(' e ')}, valor integral`, valor: total });
    }
    return total;
  },
  async acertar(riderId, forma, valor) {
    store.set((s) => ({ ...s, acertados: { ...s.acertados, [riderId]: forma } }));
    if (forma === 'caixa') {
      await mockCaixa.registrar({ hora: '20h41', kind: 'despesa', desc: `Acerto de taxas com ${riderId[0]?.toUpperCase()}${riderId.slice(1)}`, valor: -valor });
    }
  },
};
