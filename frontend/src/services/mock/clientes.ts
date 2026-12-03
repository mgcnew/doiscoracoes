import type { ClientesService } from '../contracts/clientes';
import type { Customer } from '@/domain/clientes';
import { CUSTOMERS } from '@/mocks/clientes';
import { createStore } from './store';

const store = createStore<Customer[]>(structuredClone(CUSTOMERS));
let nextId = 1;

export const mockClientes: ClientesService = {
  // Simulado: todos já estão na memória; a tela filtra.
  temMais: () => false,
  async buscar() {},
  async carregarMais() {},
  snapshot: () => store.get(),
  subscribe: (l) => store.subscribe(l),
  async cadastrar(c) {
    const customer: Customer = {
      id: `c${nextId++}`,
      nome: c.nome,
      tel: c.tel,
      desde: 'novembro de 2026',
      resumo: 'Cliente novo.',
      pedidos: '0 pedidos',
      restr: c.restr,
      restrShort: c.restr,
      contatos: [{ icon: 'tel', v: c.tel, label: 'Celular' }, ...(c.endereco ? [{ icon: 'local' as const, v: c.endereco, label: 'Casa, taxa calculada pela rota' }] : [])],
      prefs: c.prefs,
      hist: [],
    };
    store.set((list) => [customer, ...list]);
    return customer;
  },
};
