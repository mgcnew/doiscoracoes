import type { FornecedoresService } from '../contracts/fornecedores';
import type { Supplier } from '@/domain/fornecedores';
import { brlCentavos } from '@/lib/format';
import { api } from './client';
import { createStore } from '../mock/store';

/** Como o backend devolve (`backend/src/compras`). Valores em centavos; datas AAAA-MM-DD. */
export interface FornecedorApi {
  id: string;
  nome: string;
  documento: string | null;
  contato: string | null;
  observacoes: string | null;
  condicaoPadrao: string | null;
  emAberto: number;
  contasEmAberto: number;
  vencidas: number;
  compradoNoMes: number;
  ultimaCompra: string | null;
  historico: Array<{ data: string; titulo: string; detalhe: string; forma: string; valor: number }>;
  pendencias: Array<{ id: string; nota: string | null; item: string; quantidade: number; valor: number }>;
}

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const documento = (d: string) => (d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4'));

function paraSupplier(f: FornecedorApi): Supplier {
  return {
    id: f.id,
    nome: f.nome,
    tipo: f.observacoes ?? f.condicaoPadrao ?? '',
    aberto: f.vencidas ? `${f.vencidas} ${f.vencidas === 1 ? 'vencida' : 'vencidas'}` : f.contasEmAberto ? `${f.contasEmAberto} ${f.contasEmAberto === 1 ? 'conta' : 'contas'}` : '',
    dados: [f.documento ? `${f.documento.length === 14 ? 'CNPJ' : 'CPF'} ${documento(f.documento)}` : 'Sem CPF ou CNPJ cadastrado', f.contato, f.condicaoPadrao].filter(Boolean).join('. ') + '.',
    cards: [
      ['Comprado no mês', brlCentavos(f.compradoNoMes)],
      ['Em aberto', brlCentavos(f.emAberto)],
      ['Última compra', f.ultimaCompra ? ddmm(f.ultimaCompra) : '—'],
    ],
    hist: f.historico.map((h) => ({ data: ddmm(h.data), titulo: h.titulo, sub: h.detalhe, forma: h.forma, valor: h.valor / 100 })),
    pendencias: f.pendencias.map((p) => ({ id: p.id, texto: `${p.nota ? `NF-e ${p.nota}: ` : ''}faltou ${p.quantidade / 1000} de ${p.item}`, valor: p.valor / 100 })),
  };
}

const store = createStore<Supplier[]>([], { carregado: false });
let assinantes = 0;
const chave = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `c-${Date.now()}-${Math.random().toString(36).slice(2)}`);

export async function fornecedoresApi(): Promise<FornecedorApi[]> {
  return (await api<{ fornecedores: FornecedorApi[] }>('GET', '/fornecedores')).fornecedores;
}

async function recarregar(): Promise<void> {
  const lista = await fornecedoresApi();
  store.set(() => lista.map(paraSupplier));
}

export const httpFornecedores: FornecedoresService = {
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
  async registrarCompraNaHora(c) {
    await api('POST', '/compras/na-hora', {
      chave: chave(),
      fornecedorId: c.fornecedorId,
      valor: Math.round(c.valor * 100),
      descricao: c.descricao,
      categoria: c.categoria,
      origem: c.origem === 'caixa' ? 'caixa' : 'conta',
      contaId: c.origem === 'caixa' ? null : c.origem,
    });
    await recarregar();
  },
  async cadastrar(f) {
    await api('POST', '/fornecedores', { nome: f.nome, documento: f.documento || null, contato: f.contato || null, observacoes: f.observacoes || null, confirmarParecido: !!f.confirmarParecido });
    await recarregar();
  },
  async resolverPendencia(id, resolucao, observacao) {
    await api('POST', `/fornecedores/pendencias/${id}/resolver`, { resolucao, observacao: observacao || null });
    await recarregar();
  },
};
