import type { FormatoMesa } from '@/domain/pedidos';
import type { ConfiguracoesService } from '../contracts/configuracoes';
import { CONFIGURACOES } from '@/mocks/configuracoes';
import { DIAS, type Canal, type Configuracoes, type Dia, type TurnoId } from '@/domain/configuracoes';
import { api } from './client';

/** Como o backend guarda (`backend/src/cardapio/horarios.ts`): 0 = domingo ... 6 = sábado. */
interface HorariosApi {
  turnos: Array<{ id: string; nome: string; inicio: string; fim: string }>;
  dias: Partial<Record<string, string[]>>;
  especiais: Array<{ data: string; turnos: string[]; motivo: string }>;
}

interface IntegracoesApi {
  entrega: { baseCentavos: number; kmBase: number; porKmCentavos: number; maxKm: number; origem: string; cidades?: string[] };
  rotaLigada: boolean;
  whatsappLigado: boolean;
  restaurante: { nome: string; cnpj: string; endereco: string; telefone: string };
}

interface ParametrosApi {
  servico: { percentualCentesimos: number; canais: Canal[] };
  caixa: { limiteDespesaCentavos: number; categorias: string[] };
  salao: { mesas: number; motivosRecusa: string[]; atrasoCozinhaMinutos: number; formatos?: Record<string, FormatoMesa> };
  pagamento: { bandeirasVale: string[] };
  estoque: { protecaoCardapio: boolean; avisoValidadeDias: number };
}

const INDICE: Record<Dia, string> = {
  Domingo: '0',
  Segunda: '1',
  Terça: '2',
  Quarta: '3',
  Quinta: '4',
  Sexta: '5',
  Sábado: '6',
};
const TURNOS: TurnoId[] = ['almoco', 'noite'];
const centavos = (reais: number) => Math.round(reais * 100);

/** Com a API, cada seção das Configurações lê e grava no servidor (CFG-001). */
export const httpConfiguracoes: ConfiguracoesService = {
  async get() {
    const [r, integ, p] = await Promise.all([
      api<{ horarios: HorariosApi; confirmacaoAutomatica: boolean }>('GET', '/configuracoes/horarios'),
      api<IntegracoesApi>('GET', '/configuracoes/integracoes'),
      api<ParametrosApi>('GET', '/configuracoes/parametros'),
    ]);
    const base = CONFIGURACOES;
    return {
      turnos: TURNOS.map((id) => {
        const t = r.horarios.turnos.find((x) => x.id === id);
        const b = base.turnos.find((x) => x.id === id);
        return { id, titulo: b?.titulo ?? id, destaque: b?.destaque ?? '', inicio: t?.inicio ?? '', fim: t?.fim ?? '' };
      }),
      // Os turnos dos produtos são almoço e noite; outro id não entra na tela.
      especiais: r.horarios.especiais.map((e) => ({ data: e.data, motivo: e.motivo, turnos: TURNOS.filter((t) => e.turnos.includes(t)) })),
      horarios: Object.fromEntries(
        DIAS.map((d) => [d, { almoco: !!r.horarios.dias[INDICE[d]]?.includes('almoco'), noite: !!r.horarios.dias[INDICE[d]]?.includes('noite') }]),
      ) as Configuracoes['horarios'],
      cardapio: { confirmarPedidos: !r.confirmacaoAutomatica },
      restaurante: integ.restaurante,
      entrega: { base: integ.entrega.baseCentavos / 100, kmBase: integ.entrega.kmBase, porKm: integ.entrega.porKmCentavos / 100, maxKm: integ.entrega.maxKm, origem: integ.entrega.origem, cidades: integ.entrega.cidades ?? [] },
      integracoes: { rota: integ.rotaLigada, whatsapp: integ.whatsappLigado },
      servico: { percentual: p.servico.percentualCentesimos / 100, canais: p.servico.canais },
      caixa: { limiteDespesa: p.caixa.limiteDespesaCentavos / 100, categorias: p.caixa.categorias },
      salao: { mesas: p.salao.mesas, motivosRecusa: p.salao.motivosRecusa, atrasoCozinha: p.salao.atrasoCozinhaMinutos, formatos: p.salao.formatos ?? {} },
      pagamento: p.pagamento,
      estoque: { protecaoCardapio: p.estoque.protecaoCardapio, avisoValidade: p.estoque.avisoValidadeDias },
    };
  },
  async salvarRestaurante(r) {
    await api('PUT', '/configuracoes/restaurante', r);
  },
  async salvarHorarios({ turnos, horarios, especiais }) {
    const validos = turnos.filter((t) => t.inicio && t.fim).map((t) => ({ id: t.id, nome: t.id === 'almoco' ? 'Almoço' : 'Noite', inicio: t.inicio, fim: t.fim }));
    const dias = Object.fromEntries(DIAS.map((d) => [INDICE[d], TURNOS.filter((k) => horarios[d][k] && validos.some((t) => t.id === k))]));
    await api('PUT', '/configuracoes/horarios', { turnos: validos, dias, especiais: especiais.map((e) => ({ ...e, turnos: e.turnos.filter((k) => validos.some((t) => t.id === k)) })) });
  },
  async salvarEntrega(e) {
    await api('PUT', '/configuracoes/entrega', { baseCentavos: centavos(e.base), kmBase: e.kmBase, porKmCentavos: centavos(e.porKm), maxKm: e.maxKm, origem: e.origem, cidades: e.cidades });
  },
  async salvarServico(s) {
    await api('PUT', '/configuracoes/servico', { percentualCentesimos: Math.round(s.percentual * 100), canais: s.canais });
  },
  async salvarCardapio(c) {
    await api('PUT', '/configuracoes/cardapio', { confirmacaoAutomatica: !c.confirmarPedidos });
  },
  async salvarSalao(s) {
    await api('PUT', '/configuracoes/salao', { mesas: s.mesas, motivosRecusa: s.motivosRecusa, atrasoCozinhaMinutos: s.atrasoCozinha, formatos: s.formatos ?? {} });
  },
  async salvarPagamento(p) {
    await api('PUT', '/configuracoes/pagamento', p);
  },
  async salvarEstoque(e) {
    await api('PUT', '/configuracoes/estoque', { protecaoCardapio: e.protecaoCardapio, avisoValidadeDias: e.avisoValidade });
  },
  async bandeirasVale() {
    return (await api<ParametrosApi>('GET', '/configuracoes/parametros')).pagamento.bandeirasVale;
  },
  async atrasoCozinha() {
    return (await api<ParametrosApi>('GET', '/configuracoes/parametros')).salao.atrasoCozinhaMinutos;
  },
  async salvarCaixa(c) {
    await api('PUT', '/configuracoes/caixa', { limiteDespesaCentavos: centavos(c.limiteDespesa), categorias: c.categorias });
  },
};
