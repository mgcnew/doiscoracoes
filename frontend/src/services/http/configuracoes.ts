import type { ConfiguracoesService } from '../contracts/configuracoes';
import { DIAS, type Configuracoes, type Dia } from '@/domain/configuracoes';
import { api } from './client';
import { mockConfiguracoes } from '../mock/configuracoes';

/** Como o backend guarda (`backend/src/cardapio/horarios.ts`): 0 = domingo ... 6 = sábado. */
interface HorariosApi {
  turnos: Array<{ id: string; nome: string; inicio: string; fim: string }>;
  dias: Partial<Record<string, string[]>>;
  especiais: Array<{ data: string; turnos: string[]; motivo: string }>;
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
const texto = (h: string) => h.replace(':00', 'h').replace(':', 'h');
let especiais: HorariosApi['especiais'] = [];

/**
 * Com a API, os horários e a confirmação dos pedidos do cardápio são do servidor; o resto da tela
 * continua simulado até cada parte ter backend (taxas na etapa 11b, impressão na Celark).
 */
export const httpConfiguracoes: ConfiguracoesService = {
  async get() {
    const [base, r] = await Promise.all([mockConfiguracoes.get(), api<{ horarios: HorariosApi; confirmacaoAutomatica: boolean }>('GET', '/configuracoes/horarios')]);
    especiais = r.horarios.especiais;
    const turno = (id: 'almoco' | 'noite') => r.horarios.turnos.find((t) => t.id === id);
    return {
      ...base,
      turnos: (['almoco', 'noite'] as const).map((id, k) => {
        const t = turno(id);
        const b = base.turnos[k];
        return {
          titulo: b?.titulo ?? id,
          destaque: b?.destaque ?? '',
          id,
          inicio: t?.inicio ?? '',
          fim: t?.fim ?? '',
          horario: t ? `${texto(t.inicio)} às ${texto(t.fim)}` : 'Não configurado',
        };
      }),
      horarios: Object.fromEntries(
        DIAS.map((d) => [
          d,
          {
            almoco: !!r.horarios.dias[INDICE[d]]?.includes('almoco'),
            noite: !!r.horarios.dias[INDICE[d]]?.includes('noite'),
          },
        ]),
      ) as Configuracoes['horarios'],
      cardapio: { confirmarPedidos: !r.confirmacaoAutomatica },
    };
  },
  async salvar(c) {
    const turnos = c.turnos.flatMap((t) => (t.id && t.inicio && t.fim ? [{ id: t.id, nome: t.id === 'almoco' ? 'Almoço' : 'Noite', inicio: t.inicio, fim: t.fim }] : []));
    const dias = Object.fromEntries(DIAS.map((d) => [INDICE[d], (['almoco', 'noite'] as const).filter((k) => c.horarios[d][k] && turnos.some((t) => t.id === k))]));
    await api('PUT', '/configuracoes/horarios', { turnos, dias, especiais });
    await api('PUT', '/configuracoes/cardapio', {
      confirmacaoAutomatica: !c.cardapio.confirmarPedidos,
    });
    await mockConfiguracoes.salvar(c);
  },
};
