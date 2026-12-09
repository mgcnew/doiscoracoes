import { mockCardapio } from './cardapio';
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
  async porTelefone(tel) {
    const d = tel.replace(/\D/g, '');
    return store.get().find((c) => c.tel.replace(/\D/g, '') === d) ?? null;
  },
  async procurar(texto) {
    const t = texto.trim().toLowerCase();
    return store.get().filter((c) => !t || c.nome.toLowerCase().includes(t)).slice(0, 8);
  },
  async alterar(id, d) {
    store.set((l) => l.map((c) => (c.id === id ? { ...c, ...(d.nome && { nome: d.nome }), ...(d.tel !== undefined && { tel: d.tel }), ...(d.prefs && { prefs: d.prefs }), ...(d.restr !== undefined && { restr: d.restr }), ...(d.restrShort !== undefined && { restrShort: d.restrShort }) } : c)));
  },
  /** Demonstração: o mesmo álbum começado do cardápio. */
  async fidelidade() {
    return mockCardapio.fidelidade([]);
  },
  async definirCredito(id, limite, restricao) {
    store.set((l) => l.map((c) => (c.id === id ? { ...c, limiteCredito: limite, restricaoCredito: restricao } : c)));
  },
  async adicionarEndereco(id, e) {
    store.set((l) =>
      l.map((c) =>
        c.id === id
          ? {
              ...c,
              enderecos: [...(c.enderecos ?? []).map((x) => (e.preferido ? { ...x, preferido: false } : x)), { ...e, id: `end-${Date.now()}` }],
              contatos: [...c.contatos, { icon: 'local' as const, v: e.endereco, label: `${e.rotulo}${e.preferido ? ', preferido' : ''}` }],
            }
          : c,
      ),
    );
  },
  async alterarEndereco(id, enderecoId, e) {
    store.set((l) => l.map((c) => (c.id === id ? { ...c, enderecos: (c.enderecos ?? []).map((x) => (x.id === enderecoId ? { ...x, ...e } : e.preferido ? { ...x, preferido: false } : x)) } : c)));
  },
  async removerEndereco(id, enderecoId) {
    store.set((l) => l.map((c) => (c.id === id ? { ...c, enderecos: (c.enderecos ?? []).filter((x) => x.id !== enderecoId) } : c)));
  },
  async bloquear(id, motivo) {
    store.set((l) => l.map((c) => (c.id === id ? { ...c, bloqueio: motivo ? { desde: new Date().toLocaleDateString('pt-BR'), motivo } : null } : c)));
  },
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
