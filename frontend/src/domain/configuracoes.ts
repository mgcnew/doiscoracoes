import type { FormatoMesa } from './pedidos';
/** Configurações gerais do restaurante. */

export const DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'] as const;
export type Dia = (typeof DIAS)[number];

export type Canal = 'salao' | 'balcao' | 'retirada' | 'delivery';
export const CANAIS: Array<{ id: Canal; label: string }> = [
  { id: 'salao', label: 'Salão' },
  { id: 'balcao', label: 'Balcão' },
  { id: 'retirada', label: 'Retirada' },
  { id: 'delivery', label: 'Delivery' },
];

export type TurnoId = 'almoco' | 'noite';

/** EST-02: até `ateKm` (desde o fim da faixa anterior), a entrega custa `taxa` reais. */
export interface FaixaEntrega {
  ateKm: number;
  taxa: number;
}

/** A faixa em que a distância cai e onde ela começa; `null` se passar da última (fora da área). */
export function faixaDaDistancia(km: number, faixas: FaixaEntrega[]): { faixa: FaixaEntrega; deKm: number } | null {
  const i = faixas.findIndex((f) => km <= f.ateKm + 1e-9);
  const faixa = faixas[i];
  return faixa ? { faixa, deKm: faixas[i - 1]?.ateKm ?? 0 } : null;
}

export interface Configuracoes {
  restaurante: { nome: string; cnpj: string; telefone: string; endereco: string };
  /** Turnos de venda: almoço (restaurante) e noite (pizzaria), "HH:MM". */
  turnos: Array<{ id: TurnoId; titulo: string; destaque: string; inicio: string; fim: string }>;
  /** Aberto ou fechado em cada turno de cada dia. */
  horarios: Record<Dia, Record<TurnoId, boolean>>;
  /** C-Q16.1: feriados e datas especiais (aaaa-mm-dd); valem no lugar da semana. Sem turnos = fechado. */
  especiais: Array<{ data: string; turnos: TurnoId[]; motivo: string }>;
  /** EST-02: faixas por distância; cada uma vale de onde a anterior termina até `ateKm`. Taxa em reais. Acima da última, fora da área. */
  entrega: { faixas: FaixaEntrega[]; origem: string; /** CLI-004: cidades onde entrega; vazio, sem controle. */ cidades: string[] };
  /** Situação das integrações (as chaves ficam no servidor). */
  integracoes: { rota: boolean; whatsapp: boolean };
  /** FIN-003, FIN-068: percentual (ex.: 10) e canais em que a taxa de serviço vale. */
  servico: { percentual: number; canais: Canal[] };
  /** FIN-010: o limite só avisa. O fundo de troco é contado a cada abertura (FIN-009), não é configuração. */
  caixa: { limiteDespesa: number; categorias: string[] };
  /** Mesas do mapa, motivos de recusa e minutos para destacar pedido atrasado na cozinha. */
  /** MES-003: `formatos` só das mesas fora do padrão (quadrada de 4), pelo número da mesa. */
  salao: { mesas: number; motivosRecusa: string[]; atrasoCozinha: number; formatos?: Record<string, FormatoMesa> };
  cardapio: { confirmarPedidos: boolean };
  /** C-Q02, PAG-002: bandeiras de vale aceitas (cada uma com taxa própria na maquininha). */
  pagamento: { bandeirasVale: string[] };
  /** C-Q11, FIN-024: esconder do cardápio digital o produto sem saldo; dias de aviso da validade. */
  estoque: { protecaoCardapio: boolean; avisoValidade: number };
}

/**
 * Seções da tela e quem altera cada uma (D-06, CFG-001): as sensíveis só os proprietários;
 * as do dia a dia também quem tem "Alterar configurações do dia a dia".
 */
export type SecaoId = 'restaurante' | 'horarios' | 'entrega' | 'servico' | 'cardapio' | 'salao' | 'caixa' | 'pagamento' | 'estoque' | 'usuarios' | 'impressao' | 'aparelho' | 'acesso' | 'whatsapp' | 'backup';
export type QuemAltera = 'proprietarios' | 'dia_a_dia' | 'aparelho' | 'ninguem';

export interface Secao {
  id: SecaoId;
  titulo: string;
  resumo: string;
  quem: QuemAltera;
}

export const GRUPOS_SECOES: Array<{ nome: string; secoes: Secao[] }> = [
  {
    nome: 'Restaurante',
    secoes: [
      { id: 'restaurante', titulo: 'Dados do restaurante', resumo: 'Nome, CNPJ, telefone e endereço que saem no cardápio e no cupom.', quem: 'proprietarios' },
      { id: 'horarios', titulo: 'Horários', resumo: 'Quando o almoço e a noite abrem, e em que dias da semana.', quem: 'dia_a_dia' },
    ],
  },
  {
    nome: 'Vendas',
    secoes: [
      { id: 'entrega', titulo: 'Taxa de entrega', resumo: 'Faixas de distância, o valor de cada uma e até onde o restaurante entrega.', quem: 'proprietarios' },
      { id: 'servico', titulo: 'Taxa de serviço', resumo: 'Percentual e em quais canais ela é cobrada.', quem: 'proprietarios' },
      { id: 'cardapio', titulo: 'Cardápio digital', resumo: 'Link do cardápio e se os pedidos esperam confirmação.', quem: 'dia_a_dia' },
      { id: 'whatsapp', titulo: 'WhatsApp', resumo: 'Conectar o WhatsApp do restaurante para avisar o cliente e responder a quem escreve.', quem: 'proprietarios' },
      { id: 'salao', titulo: 'Salão e cozinha', resumo: 'Mesas do mapa, motivos para recusar um pedido e quando o pedido fica atrasado na cozinha.', quem: 'dia_a_dia' },
      { id: 'estoque', titulo: 'Estoque e validade', resumo: 'Esconder do cardápio digital o que acabou e quantos dias antes avisar da validade.', quem: 'proprietarios' },
    ],
  },
  {
    nome: 'Dinheiro',
    secoes: [
      { id: 'caixa', titulo: 'Caixa do turno', resumo: 'Limite de aviso para despesas e as categorias delas.', quem: 'proprietarios' },
      { id: 'pagamento', titulo: 'Formas de pagamento', resumo: 'Bandeiras de vale aceitas e para onde vai o dinheiro de cada meio.', quem: 'proprietarios' },
    ],
  },
  {
    nome: 'Equipe e acesso',
    secoes: [
      { id: 'usuarios', titulo: 'Usuários e permissões', resumo: 'Quem entra no sistema, com qual perfil e o que cada pessoa pode fazer.', quem: 'proprietarios' },
      { id: 'acesso', titulo: 'Acesso pela rede', resumo: 'Quem pode entrar fora do Wi-Fi do restaurante.', quem: 'proprietarios' },
    ],
  },
  {
    nome: 'Equipamentos',
    secoes: [
      { id: 'impressao', titulo: 'Impressão', resumo: 'Instalar o serviço para Windows e escolher as impressoras da cozinha e do caixa.', quem: 'aparelho' },
      // INT-005: guardado no aparelho, não no servidor; também no menu da pessoa.
      { id: 'aparelho', titulo: 'Este aparelho', resumo: 'Bobina de 80 ou 58 mm e modo PDV para tela de toque.', quem: 'aparelho' },
    ],
  },
  {
    nome: 'Dados',
    secoes: [{ id: 'backup', titulo: 'Backup e restauração', resumo: 'Baixar uma cópia de tudo, com senha, e voltar a partir dela.', quem: 'proprietarios' }],
  },
];

export const SECOES: Secao[] = GRUPOS_SECOES.flatMap((g) => g.secoes);

export function secaoPorId(id: SecaoId): Secao {
  const s = SECOES.find((x) => x.id === id);
  if (!s) throw new Error(`Seção desconhecida: ${id}`);
  return s;
}

export const QUEM_ALTERA: Record<QuemAltera, string> = {
  proprietarios: 'Só os proprietários alteram',
  dia_a_dia: 'Proprietários e quem tem "Alterar configurações do dia a dia"',
  aparelho: 'Vale só para este aparelho, para quem entrar nele',
  ninguem: 'Só consulta',
};

export function podeAlterar(secao: Secao, quem: { proprietario: boolean; diaADia: boolean }): boolean {
  if (secao.quem === 'ninguem') return false;
  if (secao.quem === 'aparelho') return true;
  return quem.proprietario || (secao.quem === 'dia_a_dia' && quem.diaADia);
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
export const horaValida = (h: string) => HORA.test(h);

/** Lista de texto: sem vazios e sem repetir (categorias, motivos de recusa). */
export const limparLista = (l: string[]) => [...new Set(l.map((x) => x.trim()).filter(Boolean))];

/**
 * O que está sendo editado na tela, com os números como texto (como a pessoa digita).
 * Uma seção tem alterações quando o rascunho dela difere do que veio salvo.
 */
export interface Rascunho {
  restaurante: Configuracoes['restaurante'];
  horarios: Pick<Configuracoes, 'turnos' | 'horarios' | 'especiais'>;
  entrega: { faixas: Array<{ ateKm: string; taxa: string }>; origem: string; /** Separadas por vírgula. */ cidades: string };
  servico: { percentual: string; canais: Canal[] };
  cardapio: Configuracoes['cardapio'];
  salao: { mesas: string; motivosRecusa: string[]; atrasoCozinha: string; formatos: Record<string, FormatoMesa> };
  caixa: { limiteDespesa: string; categorias: string[] };
  pagamento: { bandeirasVale: string[] };
  estoque: { protecaoCardapio: boolean; avisoValidade: string };
}
export type SecaoEditavel = keyof Rascunho;

const decimal = (n: number) => String(n).replace('.', ',');
const dataBR = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
function dataIso(br: string): string | null {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(br)) return null;
  const iso = `${br.slice(6)}-${br.slice(3, 5)}-${br.slice(0, 2)}`;
  return Number.isNaN(Date.parse(`${iso}T12:00:00Z`)) || new Date(`${iso}T12:00:00Z`).toISOString().slice(0, 10) !== iso ? null : iso;
}
const reais = (n: number) => n.toFixed(2).replace('.', ',');

export function rascunhoDe(c: Configuracoes): Rascunho {
  return {
    restaurante: { ...c.restaurante },
    horarios: { turnos: c.turnos.map((t) => ({ ...t })), horarios: structuredClone(c.horarios), especiais: c.especiais.map((e) => ({ ...e, data: dataBR(e.data), turnos: [...e.turnos] })) },
    entrega: { faixas: c.entrega.faixas.map((f) => ({ ateKm: decimal(f.ateKm), taxa: reais(f.taxa) })), origem: c.entrega.origem, cidades: c.entrega.cidades.join(', ') },
    servico: { percentual: decimal(c.servico.percentual), canais: [...c.servico.canais] },
    cardapio: { ...c.cardapio },
    salao: { mesas: String(c.salao.mesas), motivosRecusa: [...c.salao.motivosRecusa], atrasoCozinha: String(c.salao.atrasoCozinha), formatos: structuredClone(c.salao.formatos ?? {}) },
    caixa: { limiteDespesa: reais(c.caixa.limiteDespesa), categorias: [...c.caixa.categorias] },
    pagamento: { bandeirasVale: [...c.pagamento.bandeirasVale] },
    estoque: { protecaoCardapio: c.estoque.protecaoCardapio, avisoValidade: String(c.estoque.avisoValidade) },
  };
}

export const alterada = (s: SecaoEditavel, r: Rascunho, salvo: Configuracoes) => JSON.stringify(r[s]) !== JSON.stringify(rascunhoDe(salvo)[s]);

/** "8", "8,50", "R$ 1.234,50" → número; vazio ou inválido → null. */
export function numero(t: string): number | null {
  const limpo = t.replace(/R\$\s?/, '').trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  if (!limpo) return null;
  const v = Number(limpo);
  return Number.isFinite(v) ? v : null;
}

/** Distâncias em km com precisão de metros. Ponto e vírgula são separadores decimais. */
export function quilometros(texto: string): number | null {
  const valor = texto.trim().replace(',', '.');
  return /^(?:\d+|\d*\.\d{1,3})$/.test(valor) && Number.isFinite(Number(valor)) ? Number(valor) : null;
}

type Convertida = {
  [K in SecaoEditavel]: K extends 'entrega' ? Configuracoes['entrega'] : K extends 'servico' ? Configuracoes['servico'] : K extends 'salao' ? Configuracoes['salao'] : K extends 'caixa' ? Configuracoes['caixa'] : K extends 'estoque' ? Configuracoes['estoque'] : Rascunho[K];
};

/** Confere o rascunho da seção e devolve o valor para salvar, ou o que está errado, dito para quem preenche. */
export function converter<S extends SecaoEditavel>(s: S, r: Rascunho): { ok: true; valor: Convertida[S] } | { ok: false; erro: string } {
  const ok = (valor: unknown) => ({ ok: true as const, valor: valor as Convertida[S] });
  const erro = (e: string) => ({ ok: false as const, erro: e });
  switch (s) {
    case 'restaurante':
      return r.restaurante.nome.trim() ? ok({ ...r.restaurante, nome: r.restaurante.nome.trim() }) : erro('Informe o nome do restaurante.');
    case 'horarios': {
      const t = r.horarios.turnos.find((x) => (x.inicio || x.fim) && !(horaValida(x.inicio) && horaValida(x.fim)));
      if (t) return erro(`Use horários como 18:00 no turno ${t.id === 'almoco' ? 'do almoço' : 'da noite'}.`);
      // As datas especiais são editadas como dd/mm/aaaa e guardadas como aaaa-mm-dd.
      const especiais: Configuracoes['especiais'] = [];
      for (const e of r.horarios.especiais) {
        const data = dataIso(e.data);
        if (!data) return erro('Use datas como 25/12/2026 nas datas especiais.');
        if (!e.motivo.trim()) return erro('Diga o motivo de cada data especial, como "Natal".');
        if (especiais.some((x) => x.data === data)) return erro('Cada data especial aparece uma vez só.');
        especiais.push({ data, turnos: e.turnos, motivo: e.motivo.trim() });
      }
      return ok({ ...r.horarios, especiais: especiais.sort((a, b) => a.data.localeCompare(b.data)) });
    }
    case 'entrega': {
      const e = r.entrega;
      const faixas: FaixaEntrega[] = [];
      // Linha acrescentada e deixada em branco não conta.
      for (const f of e.faixas.filter((x) => x.ateKm.trim() || x.taxa.trim())) {
        const [ateKm, taxa] = [quilometros(f.ateKm), numero(f.taxa)];
        if (ateKm === null || ateKm <= 0) return erro('Use distâncias em km nas faixas, como 1,5 ou 2.');
        if (taxa === null || taxa < 0) return erro('Use valores em reais nas faixas, como 6,00.');
        faixas.push({ ateKm, taxa: Math.round(taxa * 100) / 100 });
      }
      if (!faixas.length) return erro('Deixe pelo menos uma faixa de distância.');
      faixas.sort((a, b) => a.ateKm - b.ateKm);
      const repetida = faixas.find((f, i) => i > 0 && f.ateKm === faixas[i - 1]?.ateKm);
      if (repetida) return erro(`Há duas faixas até ${decimal(repetida.ateKm)} km.`);
      const maisBarata = faixas.find((f, i) => i > 0 && f.taxa < (faixas[i - 1]?.taxa ?? 0));
      if (maisBarata) return erro(`A faixa até ${decimal(maisBarata.ateKm)} km não pode custar menos que a anterior.`);
      return ok({ faixas, origem: e.origem.trim(), cidades: e.cidades.split(',').map((c) => c.trim()).filter(Boolean) });
    }
    case 'servico': {
      const p = numero(r.servico.percentual);
      if (p === null || p < 0 || p > 30) return erro('Use um percentual entre 0 e 30, como 10.');
      return ok({ percentual: p, canais: r.servico.canais });
    }
    case 'cardapio':
      return ok(r.cardapio);
    case 'pagamento':
      // Sem dois-pontos: a bandeira vira a chave "vale:<bandeira>" da taxa da maquininha.
      if (r.pagamento.bandeirasVale.some((b) => b.includes(':'))) return erro('Bandeira sem dois-pontos.');
      return ok({ bandeirasVale: limparLista(r.pagamento.bandeirasVale) });
    case 'salao': {
      const m = numero(r.salao.mesas);
      if (m === null || !Number.isInteger(m) || m < 1 || m > 200) return erro('Informe de 1 a 200 mesas.');
      const motivos = limparLista(r.salao.motivosRecusa);
      if (!motivos.length) return erro('Deixe pelo menos um motivo de recusa.');
      const atraso = numero(r.salao.atrasoCozinha);
      if (atraso === null || !Number.isInteger(atraso) || atraso < 1 || atraso > 120) return erro('Informe de 1 a 120 minutos para o atraso na cozinha.');
      const formatos = Object.fromEntries(Object.entries(r.salao.formatos).filter(([n]) => Number(n) <= m));
      return ok({ mesas: m, motivosRecusa: motivos, atrasoCozinha: atraso, formatos });
    }
    case 'caixa': {
      const l = numero(r.caixa.limiteDespesa);
      if (l === null || l < 0) return erro('Use um valor em reais, como 150,00.');
      const cats = limparLista(r.caixa.categorias);
      return cats.length ? ok({ limiteDespesa: l, categorias: cats }) : erro('Deixe pelo menos uma categoria de despesa.');
    }
    case 'estoque': {
      const d = numero(r.estoque.avisoValidade);
      if (d === null || !Number.isInteger(d) || d < 0 || d > 60) return erro('Informe de 0 a 60 dias para o aviso de validade.');
      return ok({ protecaoCardapio: r.estoque.protecaoCardapio, avisoValidade: d });
    }
  }
  return erro('Seção desconhecida.');
}
