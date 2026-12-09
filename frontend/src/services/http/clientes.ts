import type { Fidelidade } from '@/domain/fidelidade';
import type { ClientesService } from '../contracts/clientes';
import type { Customer } from '@/domain/clientes';
import { brlCentavos } from '@/lib/format';
import { api } from './client';
import { createStore } from '../mock/store';

/** Como o backend devolve (`backend/src/clientes`). Valores em centavos. */
interface ClienteApi {
  id: string;
  nome: string;
  telefone: string | null;
  observacoes: string | null;
  preferencias: string[];
  restricao: string | null;
  restricaoCurta: string | null;
  limiteCredito: number | null;
  restricaoCredito: boolean;
  bloqueio?: { em: string; motivo: string } | null;
  criadoEm: string;
  enderecos: Array<{ id: string; rotulo: string; endereco: string; preferido: boolean }>;
  pedidos: number;
  fiadoEmAberto: number;
  historico: Array<{ numero: number; em: string; canal: string; total: number; itens: string }>;
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const CANAL: Record<string, string> = { salao: 'Mesa', balcao: 'Balcão', retirada: 'Retirada', delivery: 'Delivery' };
const telefone = (t: string) => (t.length === 11 ? t.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3') : t.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3'));
const ddmm = (iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' }).format(new Date(iso));

function paraCustomer(c: ClienteApi): Customer {
  const d = new Date(c.criadoEm);
  const credito = [c.restricaoCredito && 'com restrição de crédito', c.limiteCredito !== null && `limite de fiado ${brlCentavos(c.limiteCredito)}`, c.fiadoEmAberto > 0 && `deve ${brlCentavos(c.fiadoEmAberto)} no fiado`].filter(Boolean);
  return {
    id: c.id,
    nome: c.nome,
    tel: c.telefone ? telefone(c.telefone) : '',
    desde: `${MESES[d.getMonth()]} de ${d.getFullYear()}`,
    resumo: [c.observacoes, credito.length ? `${credito.join(', ')}.` : null].filter(Boolean).join(' ') || '',
    pedidos: `${c.pedidos} ${c.pedidos === 1 ? 'pedido' : 'pedidos'}`,
    ...(c.restricao && { restr: c.restricao }),
    ...(c.restricaoCurta && { restrShort: c.restricaoCurta }),
    contatos: [
      ...(c.telefone ? [{ icon: 'tel' as const, v: telefone(c.telefone), label: 'Telefone' }] : []),
      ...c.enderecos.map((e) => ({ icon: 'local' as const, v: e.endereco, label: `${e.rotulo}${e.preferido ? ', preferido' : ''}` })),
    ],
    prefs: c.preferencias,
    observacoes: c.observacoes ?? '',
    enderecos: c.enderecos,
    limiteCredito: c.limiteCredito,
    restricaoCredito: c.restricaoCredito,
    fiadoEmAberto: c.fiadoEmAberto,
    bloqueio: c.bloqueio ? { desde: new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(new Date(c.bloqueio.em)), motivo: c.bloqueio.motivo } : null,
    hist: c.historico.map((h) => ({ data: ddmm(h.em), n: `#${h.numero}`, itens: h.itens, tipo: CANAL[h.canal] ?? h.canal, v: brlCentavos(h.total) })),
  };
}

const store = createStore<Customer[]>([], { carregado: false });
let assinantes = 0;

/** Página atual: 50 por vez, com a busca no servidor (nome ou telefone). */
const POR_PAGINA = 50;
let busca = '';
let temMais = false;

async function pagina(offset: number) {
  const q = new URLSearchParams({ offset: String(offset), limite: String(POR_PAGINA), ...(busca && { busca }) });
  return api<{ clientes: ClienteApi[]; temMais: boolean }>('GET', `/clientes?${q}`);
}

async function recarregar(): Promise<void> {
  const r = await pagina(0);
  temMais = r.temMais;
  store.set(() => r.clientes.map(paraCustomer));
}

export const httpClientes: ClientesService = {
  carregado: () => store.carregado(),
  snapshot: () => store.get(),
  subscribe(listener) {
    const off = store.subscribe(listener);
    if (assinantes++ === 0) void recarregar().catch(() => store.marcarCarregado());
    return () => {
      off();
      assinantes--;
    };
  },
  temMais: () => temMais,
  async porTelefone(tel) {
    const r = await api<{ cliente: ClienteApi | null }>('GET', `/clientes/por-telefone?telefone=${encodeURIComponent(tel.replace(/\D/g, ''))}`);
    return r.cliente ? paraCustomer(r.cliente) : null;
  },
  async procurar(texto) {
    const q = new URLSearchParams({ offset: '0', limite: '8', ...(texto.trim() && { busca: texto.trim() }) });
    return (await api<{ clientes: ClienteApi[] }>('GET', `/clientes?${q}`)).clientes.map(paraCustomer);
  },
  async alterar(id, d) {
    await api('PATCH', `/clientes/${id}`, {
      ...(d.nome !== undefined && { nome: d.nome }),
      ...(d.tel !== undefined && { telefone: d.tel || null }),
      ...(d.observacoes !== undefined && { observacoes: d.observacoes || null }),
      ...(d.prefs !== undefined && { preferencias: d.prefs }),
      ...(d.restr !== undefined && { restricao: d.restr || null }),
      ...(d.restrShort !== undefined && { restricaoCurta: d.restrShort || null }),
      confirmarTelefone: !!d.confirmarTelefone,
    });
    await recarregar();
  },
  async fidelidade(id) {
    const r = await api<Omit<Fidelidade, 'nome'>>('GET', `/clientes/${id}/fidelidade`);
    return { nome: null, ...r };
  },
  async definirCredito(id, limite, restricao) {
    await api('PUT', `/clientes/${id}/credito`, { limite, restricaoCredito: restricao });
    await recarregar();
  },
  async adicionarEndereco(id, e) {
    await api('POST', `/clientes/${id}/enderecos`, e);
    await recarregar();
  },
  async alterarEndereco(id, enderecoId, e) {
    await api('PUT', `/clientes/${id}/enderecos/${enderecoId}`, e);
    await recarregar();
  },
  async removerEndereco(id, enderecoId) {
    await api('DELETE', `/clientes/${id}/enderecos/${enderecoId}`);
    await recarregar();
  },
  async bloquear(id, motivo) {
    if (motivo === null) await api('DELETE', `/clientes/${id}/bloqueio`);
    else await api('PUT', `/clientes/${id}/bloqueio`, { motivo });
    await recarregar();
  },
  async buscar(texto) {
    busca = texto.trim();
    await recarregar();
  },
  async carregarMais() {
    const r = await pagina(store.get().length);
    temMais = r.temMais;
    const novos = r.clientes.map(paraCustomer);
    store.set((atuais) => [...atuais, ...novos.filter((n) => !atuais.some((a) => a.id === n.id))]);
  },
  async cadastrar(c) {
    const { id } = await api<{ id: string }>('POST', '/clientes', {
      nome: c.nome,
      telefone: c.tel,
      preferencias: c.prefs,
      restricao: c.restr ?? null,
      endereco: c.endereco ? { rotulo: 'Casa', endereco: c.endereco } : null,
      confirmarTelefone: !!c.confirmarTelefone,
    });
    await recarregar();
    const novo = store.get().find((x) => x.id === id);
    if (!novo) throw new Error('Cliente cadastrado, mas não apareceu na lista. Recarregue a página.');
    return novo;
  },
};
