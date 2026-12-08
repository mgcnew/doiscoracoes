import type { FinanceiroService, FinanceiroState, Maquininha } from '../contracts/financeiro';
import type { BankAccount, Bill, ContaReceber, MovimentoBanco, SituacaoSalario } from '@/domain/financeiro';
import { api } from './client';
import { createStore } from '../mock/store';

/** Como o backend devolve (`backend/src/financeiro`). Valores em centavos; datas AAAA-MM-DD. */
interface ContaPagarApi {
  id: string;
  fornecedor: string;
  descricao: string | null;
  categoria: string;
  valor: number;
  vencimento: string;
  parcela: number;
  parcelas: number;
  linhaDigitavel: string | null;
  recorrente: boolean;
  pago: number;
  restante: number;
  quitadaEm: string | null;
  pagamentos: Array<{ id: string; conta: string | null; origem: 'conta' | 'caixa' | 'desconto'; desfeito: boolean; reversao: boolean }>;
  funcionarioId: string | null;
}
interface SituacaoSalarioApi {
  conta: ContaPagarApi;
  funcionario: { id: string; nome: string };
  devido: number;
  debitos: SituacaoSalario['debitos'];
}
interface ContaFinanceiraApi {
  id: string;
  nome: string;
  tipo: 'banco' | 'maquininha' | 'outra';
  banco: string | null;
  saldoCalculado: number;
  ultimoInformado: { valor: number; por: string; em: string } | null;
  extrato: Array<{ em: string; descricao: string; valor: number }>;
}
interface ContaReceberApi {
  id: string;
  cliente: string;
  descricao: string;
  valor: number;
  restante: number;
  vencimento: string | null;
  vencida: boolean;
}
interface DespesasApi {
  total: number;
  fixas: number;
  variaveis: number;
  naoPagas: number;
  pago: number;
  caixa: { saidas: number; total: number; maisFrequente: string; vezes: number };
  categorias: Array<{ nome: string; tipo: 'fixa' | 'variavel'; valor: number }>;
}

const FUSO = 'America/Sao_Paulo';
const hojeIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const paraIso = (ddmmaaaa: string) => {
  const [d, m, a] = ddmmaaaa.split('/');
  return `${a}-${m}-${d}`;
};
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const diaSemana = (iso: string) => new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`)).replace('-feira', '');
const diasAte = (iso: string) => Math.round((Date.parse(`${iso}T12:00:00Z`) - Date.parse(`${hojeIso()}T12:00:00Z`)) / 86_400_000);
const reais = (c: number) => c / 100;
const centavos = (v: number) => Math.round(v * 100);
const chave = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `f-${Date.now()}-${Math.random().toString(36).slice(2)}`);

function paraBill(c: ContaPagarApi): Bill {
  // FUN-004: o desconto no salário não sai de conta nenhuma; a conta mostrada é a do dinheiro que saiu.
  const vivos = c.pagamentos.filter((p) => !p.reversao && !p.desfeito);
  const ultimo = [...vivos].reverse().find((p) => p.origem !== 'desconto') ?? vivos.at(-1);
  const descricao = [c.descricao, c.parcelas > 1 ? `parcela ${c.parcela} de ${c.parcelas}` : null, c.recorrente ? 'todo mês' : null].filter(Boolean).join(', ');
  return {
    id: c.id,
    data: ddmm(c.vencimento),
    dia: diaSemana(c.vencimento),
    d: diasAte(c.vencimento),
    fornecedor: c.fornecedor,
    descricao: descricao ? descricao.charAt(0).toUpperCase() + descricao.slice(1) : c.pago > 0 ? `Pago ${(c.pago / 100).toFixed(2).replace('.', ',')}` : 'Conta avulsa',
    categoria: c.categoria,
    valor: reais(c.quitadaEm ? c.valor : c.restante),
    total: reais(c.valor),
    pago: reais(c.pago),
    boleto: !!c.linhaDigitavel,
    ...(c.linhaDigitavel && { linhaDigitavel: c.linhaDigitavel }),
    ...(c.quitadaEm && { pagaEm: ddmm(c.quitadaEm), conta: ultimo?.origem === 'caixa' ? 'Caixa do turno' : ultimo?.origem === 'desconto' ? 'Descontado do que devia' : (ultimo?.conta ?? '') }),
    ...(c.funcionarioId && { funcionarioId: c.funcionarioId }),
    vencimento: `${c.vencimento.slice(8, 10)}/${c.vencimento.slice(5, 7)}/${c.vencimento.slice(0, 4)}`,
    descricaoLancada: c.descricao,
  };
}

function paraBanco(c: ContaFinanceiraApi): BankAccount {
  const inf = c.ultimoInformado;
  const dias = inf ? Math.max(0, Math.floor((Date.now() - Date.parse(inf.em)) / 86_400_000)) : 0;
  return {
    id: c.id,
    nome: c.nome,
    saldo: reais(inf ? inf.valor : c.saldoCalculado),
    ...(inf && { informadoPor: inf.por }),
    informadoEm: inf ? ddmm(new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(new Date(inf.em))) : 'nunca',
    diasDesde: inf ? dias : 0,
    calculado: reais(c.saldoCalculado),
    banco: c.banco,
    tipo: c.tipo,
  };
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const store = createStore<FinanceiroState>({
  bills: [],
  banks: [],
  despesasRegistradas: [],
  pagoNoMes: 0,
  receber: [],
  despesasMes: { mes: '', total: 0, fixas: 0, variaveis: 0, naoPagas: 0, caixa: { saidas: 0, total: 0, maisFrequente: '', vezes: 0 }, categorias: [] },
  movimentosBanco: [],
  categorias: [],
  fornecedoresConta: [],
  origens: [],
}, { carregado: false });
const contasApi = new Map<string, ContaPagarApi>();
let assinantes = 0;

async function recarregar(): Promise<void> {
  const mes = hojeIso().slice(0, 7);
  const [pagar, financeiras, receber, despesas] = await Promise.all([
    api<{ contas: ContaPagarApi[]; categorias: Array<{ nome: string }> }>('GET', '/financeiro/contas-pagar'),
    api<{ contas: ContaFinanceiraApi[] }>('GET', '/financeiro/contas-financeiras'),
    api<{ contas: ContaReceberApi[] }>('GET', '/financeiro/contas-receber'),
    api<DespesasApi>('GET', `/financeiro/despesas?mes=${mes}`),
  ]);
  contasApi.clear();
  for (const c of pagar.contas) contasApi.set(c.id, c);
  const movimentos: MovimentoBanco[] = financeiras.contas.flatMap((c) =>
    c.extrato
      .filter((l) => /^(Transferência para|Retirada pessoal|Ajuste)/.test(l.descricao))
      .map((l) => ({ tipo: l.descricao.startsWith('Transferência') ? 'Transferência entre contas' : l.descricao.startsWith('Retirada') ? 'Retirada pessoal' : 'Ajuste de saldo', desc: `${ddmm(new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(new Date(l.em)))}, ${c.nome}: ${l.descricao}`, valor: reais(Math.abs(l.valor)) })),
  );
  const receberLista: ContaReceber[] = receber.contas.map((r) => ({
    id: r.id,
    nome: r.cliente,
    desc: r.descricao,
    valor: reais(r.restante),
    quando: r.vencimento ? `${r.vencida ? 'venceu' : 'combinado'} ${ddmm(r.vencimento)}` : 'sem data combinada',
  }));
  store.set((s) => ({
    ...s,
    bills: pagar.contas.map(paraBill),
    banks: financeiras.contas.map(paraBanco),
    pagoNoMes: reais(despesas.pago),
    receber: receberLista,
    despesasMes: {
      mes: MESES[Number(mes.slice(5, 7)) - 1] ?? '',
      total: reais(despesas.total),
      fixas: reais(despesas.fixas),
      variaveis: reais(despesas.variaveis),
      naoPagas: reais(despesas.naoPagas),
      caixa: { ...despesas.caixa, total: reais(despesas.caixa.total) },
      categorias: despesas.categorias.map((c) => ({ nome: c.nome, tipo: c.tipo === 'fixa' ? 'fixa' : 'variável', valor: reais(c.valor) })),
    },
    movimentosBanco: movimentos,
    categorias: pagar.categorias.map((c) => c.nome),
    fornecedoresConta: [...new Set(pagar.contas.map((c) => c.fornecedor))].sort(),
    origens: [...financeiras.contas.map((c) => ({ value: c.id, label: c.nome })), { value: 'caixa', label: 'Dinheiro do caixa' }],
  }));
}

const recarregarSemErro = () => recarregar().catch(() => store.marcarCarregado());

export const httpFinanceiro: FinanceiroService = {
  carregado: () => store.carregado(),
  snapshot: () => store.get(),
  subscribe(listener) {
    const off = store.subscribe(listener);
    if (assinantes++ === 0) void recarregarSemErro();
    return () => {
      off();
      assinantes--;
    };
  },
  async marcarPaga(id, origem, data, valor) {
    await api('POST', `/financeiro/contas-pagar/${id}/pagamentos`, {
      chave: chave(),
      valor: centavos(valor),
      pagoEm: paraIso(data),
      origem: origem === 'caixa' ? 'caixa' : 'conta',
      contaId: origem === 'caixa' ? null : origem,
    });
    await recarregar();
  },
  async desmarcarPaga(id, motivo) {
    const c = contasApi.get(id);
    const ultimo = c && [...c.pagamentos].reverse().find((p) => !p.reversao && !p.desfeito);
    if (!ultimo) throw new Error('Esta conta não tem pagamento para desfazer.');
    await api('POST', `/financeiro/pagamentos-conta/${ultimo.id}/desfazer`, { motivo: motivo || 'Desfeito logo depois de marcar como paga' });
    await recarregar();
  },
  async situacaoSalario(id) {
    const s = await api<SituacaoSalarioApi>('GET', `/financeiro/contas-pagar/${id}/salario`);
    return { funcionario: s.funcionario.nome, restante: s.conta.restante, vencimento: ddmm(s.conta.vencimento), descricao: s.conta.descricao ?? '', devido: s.devido, debitos: s.debitos };
  },
  async pagarSalario(id, p) {
    await api('POST', `/financeiro/contas-pagar/${id}/salario`, {
      chave: chave(),
      desconto: p.desconto,
      pagoEm: paraIso(p.data),
      origem: p.origem === 'caixa' ? 'caixa' : 'conta',
      contaId: p.origem === 'caixa' ? null : p.origem,
    });
    await recarregar();
  },
  async desfazerSalario(id) {
    const c = contasApi.get(id);
    for (const p of c?.pagamentos.filter((x) => !x.reversao && !x.desfeito) ?? []) await api('POST', `/financeiro/pagamentos-conta/${p.id}/desfazer`, { motivo: 'Desfeito logo depois de pagar o salário' });
    await recarregar();
  },
  async editarConta(id, c) {
    await api('PATCH', `/financeiro/contas-pagar/${id}`, {
      fornecedor: c.fornecedor,
      descricao: c.descricao,
      categoria: c.categoria,
      valor: centavos(c.valor),
      vencimento: paraIso(c.vencimento),
      linhaDigitavel: c.linhaDigitavel,
    });
    await recarregar();
  },
  async cancelarConta(id, motivo) {
    await api('POST', `/financeiro/contas-pagar/${id}/cancelar`, { motivo });
    await recarregar();
  },
  async novaConta(c) {
    await api('POST', '/financeiro/contas-pagar', {
      fornecedor: c.fornecedor,
      categoria: c.categoria,
      valor: centavos(c.valor),
      vencimento: paraIso(c.vencimento),
      parcelas: c.parcelas,
      linhaDigitavel: c.linhaDigitavel ?? null,
      recorrente: c.repetirMensal,
      // O aviso de conta repetida já foi mostrado no formulário.
      confirmarDuplicada: true,
    });
    await recarregar();
  },
  async registrarDespesa(d) {
    const { contas } = await api<{ contas: ContaPagarApi[] }>('POST', '/financeiro/contas-pagar', {
      fornecedor: d.descricao,
      descricao: d.tipo === 'Fixa' ? 'Despesa fixa' : 'Despesa',
      categoria: d.categoria,
      valor: centavos(d.valor),
      vencimento: paraIso(d.data),
      confirmarDuplicada: true,
    });
    const nova = contas[0];
    if (d.paga && nova) {
      const origem = d.origem ?? store.get().origens[0]?.value ?? 'caixa';
      await api('POST', `/financeiro/contas-pagar/${nova.id}/pagamentos`, {
        chave: chave(),
        valor: centavos(d.valor),
        pagoEm: paraIso(d.data),
        origem: origem === 'caixa' ? 'caixa' : 'conta',
        contaId: origem === 'caixa' ? null : origem,
      });
    }
    await recarregar();
  },
  async informarSaldo(bankId, valor) {
    await api('POST', `/financeiro/contas-financeiras/${bankId}/saldo-informado`, { valor: centavos(valor) });
    await recarregar();
  },
  async definirBanco(bankId, banco) {
    await api('PUT', `/financeiro/contas-financeiras/${bankId}/banco`, { banco });
    await recarregar();
  },
  async criarConta(c) {
    await api('POST', '/financeiro/contas-financeiras', { nome: c.nome, tipo: c.tipo, saldoInicial: centavos(c.saldoInicial), saldoInicialEm: paraIso(c.desde), recebePix: c.recebePix, recebeMaquininha: c.recebeMaquininha, banco: c.banco ?? null });
    await recarregar();
  },
  async transferir(de, para, valor, descricao) {
    await api('POST', '/financeiro/transferencias', { de, para, valor: centavos(valor), descricao: descricao || null });
    await recarregar();
  },
  async ajustarSaldo(bankId, valor, motivo) {
    await api('POST', `/financeiro/contas-financeiras/${bankId}/ajustes`, { valor: centavos(valor), motivo });
    await recarregar();
  },
  async retirada(origem, valor, motivo) {
    const { pessoa } = await api<{ pessoa: { id: string } }>('GET', '/acesso/eu');
    await api('POST', '/financeiro/retiradas', { origem: origem === 'caixa' ? 'caixa' : 'conta', contaId: origem === 'caixa' ? null : origem, pessoaId: pessoa.id, valor: centavos(valor), motivo });
    await recarregar();
  },
  async maquininha() {
    const m = await api<{
      recebiveis: Array<{ id: string; meio: Maquininha['recebiveis'][number]['meio']; bandeira: string | null; origem: string; valor: number; esperado: number; vendidoEm: string; previstoPara: string | null; atrasado: boolean }>;
      conciliacoes: Array<{ id: string; creditado: number; taxa: number; creditadoEm: string; conta: string; referencia: string | null; autor: string }>;
      taxas: Record<string, { taxa?: number | null; prazoDias?: number | null }>;
    }>('GET', '/financeiro/maquininha');
    const quando = (iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(', ', ' ').replace(':', 'h');
    return {
      recebiveis: m.recebiveis.map((r) => ({ id: r.id, meio: r.meio, bandeira: r.bandeira, origem: r.origem, valor: reais(r.valor), esperado: reais(r.esperado), quando: quando(r.vendidoEm), previsto: r.previstoPara ? ddmm(r.previstoPara) : null, atrasado: r.atrasado })),
      conciliacoes: m.conciliacoes.map((c) => ({ ...c, creditado: reais(c.creditado), taxa: reais(c.taxa), creditadoEm: ddmm(c.creditadoEm) })),
      taxas: Object.fromEntries(Object.entries(m.taxas).map(([k, v]) => [k, { taxa: v.taxa != null ? v.taxa / 100 : null, prazoDias: v.prazoDias ?? null }])),
    };
  },
  async conciliar(c) {
    await api('POST', '/financeiro/maquininha/conciliacoes', { chave: chave(), itens: c.itens, creditado: centavos(c.creditado), creditadoEm: paraIso(c.data), contaDestinoId: c.contaDestino, referencia: c.referencia || null });
    await recarregar();
  },
  async definirTaxas(taxas) {
    const corpo = Object.fromEntries(Object.entries(taxas).map(([k, v]) => [k, { taxa: v?.taxa != null ? Math.round(v.taxa * 100) : null, prazoDias: v?.prazoDias ?? null }]));
    await api('PUT', '/financeiro/maquininha/taxas', corpo);
  },
  async repasses() {
    const [r, equipe] = await Promise.all([
      api<{
        servico: { recebido: number; repassado: number; disponivel: number };
        gorjeta: { recebido: number; repassado: number; disponivel: number };
        historico: Array<{ id: string; categoria: 'servico' | 'gorjeta'; valor: number; pessoa: string; em: string; origem: 'caixa' | 'conta'; autor: string }>;
        adiantamentos: Array<{ pessoaId: string; nome: string; saldo: number }>;
      }>('GET', '/financeiro/repasses'),
      api<{ pessoas: Array<{ id: string; nome: string; ativo: boolean }> }>('GET', '/pessoas').catch(() => ({ pessoas: [] })),
    ]);
    const cat = (c: { recebido: number; repassado: number; disponivel: number }) => ({ recebido: reais(c.recebido), repassado: reais(c.repassado), disponivel: reais(c.disponivel) });
    return {
      servico: cat(r.servico),
      gorjeta: cat(r.gorjeta),
      historico: r.historico.map((h) => ({ ...h, valor: reais(h.valor), quando: ddmm(new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(new Date(h.em))) })),
      adiantamentos: r.adiantamentos.map((a) => ({ ...a, saldo: reais(a.saldo) })),
      pessoas: equipe.pessoas.filter((p) => p.ativo).map((p) => ({ id: p.id, nome: p.nome })),
    };
  },
  async repassar(r) {
    await api('POST', '/financeiro/repasses', { chave: chave(), categoria: r.categoria, pessoaId: r.pessoaId, valor: centavos(r.valor), origem: r.origem === 'caixa' ? 'caixa' : 'conta', contaId: r.origem === 'caixa' ? null : r.origem });
    await recarregar();
  },
  async adiantar(a) {
    await api('POST', '/financeiro/adiantamentos', { chave: chave(), pessoaId: a.pessoaId, valor: centavos(a.valor), motivo: a.motivo, origem: a.origem === 'caixa' ? 'caixa' : 'conta', contaId: a.origem === 'caixa' ? null : a.origem });
    await recarregar();
  },
  async acertarAdiantamento(a) {
    await api('POST', '/financeiro/adiantamentos/acertos', { chave: chave(), pessoaId: a.pessoaId, valor: centavos(a.valor), motivo: a.motivo });
  },
  async receber(id, valor, meio) {
    await api('POST', `/financeiro/contas-receber/${id}/recebimentos`, { chave: chave(), valor: centavos(valor), meio });
    await recarregar();
  },
};
