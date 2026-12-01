import type { FuncionariosService, FuncionariosState } from '../contracts/funcionarios';
import type { Employee } from '@/domain/funcionarios';
import { EMPLOYEES, FUNCOES } from '@/mocks/funcionarios';
import { createStore } from './store';

const store = createStore<FuncionariosState>({ funcionarios: structuredClone(EMPLOYEES), funcoes: FUNCOES });
let nextId = 1;

/** SIMULADO: celular e perfil não são guardados e nenhum código de acesso é criado (D-11). */
export const mockFuncionarios: FuncionariosService = {
  snapshot: () => store.get(),
  subscribe: (l) => store.subscribe(l),
  async registrar(id, mov) {
    store.set((s) => ({ ...s, funcionarios: s.funcionarios.map((f) => (f.id === id ? { ...f, movs: [...f.movs, mov] } : f)) }));
  },
  async cadastrar(f) {
    const parts = f.nome.split(/\s+/);
    const employee: Employee = {
      id: `novo-${nextId++}`,
      nome: f.nome,
      ini: ((parts[0]?.[0] ?? '') + (parts[parts.length - 1]?.[0] ?? '')).toUpperCase(),
      funcao: f.funcao,
      desde: f.desde,
      movs: [],
    };
    store.set((s) => ({ ...s, funcionarios: [...s.funcionarios, employee] }));
    return employee;
  },
};
