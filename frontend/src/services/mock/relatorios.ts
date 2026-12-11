import type { RelatoriosService } from '../contracts/relatorios';
import { CAIXAS_DO_RELATORIO, ENTREGAS_DO_RELATORIO, LOGS_ASSUNTOS, LOGS_DEMO, LOGS_PESSOAS, REPORTS, VENDAS_DETALHADAS } from '@/mocks/relatorios';
import { combina } from '@/lib/busca';

const diaSP = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso));

/** Demonstração: até uma semana usa a semana de exemplo; mais que isso, o mês. */
export const mockRelatorios: RelatoriosService = {
  async periodo(p) {
    const dias = Math.round((Date.parse(p.ate) - Date.parse(p.de)) / 86_400_000) + 1;
    return { ...(dias <= 7 ? REPORTS.semana : REPORTS.mes), label: p.rotulo };
  },
  async vendasDetalhadas() {
    return structuredClone(VENDAS_DETALHADAS);
  },
  async logs(f) {
    const nome = LOGS_PESSOAS.find((p) => p.id === f.pessoa)?.nome;
    const lista = LOGS_DEMO.filter(
      (r) =>
        diaSP(r.em) >= f.periodo.de &&
        diaSP(r.em) <= f.periodo.ate &&
        (!f.pessoa || r.autor === nome) &&
        (f.assunto ? r.assunto === f.assunto : r.assunto !== 'entradas') &&
        (!f.comMotivo || !!r.motivo || !!r.autorizador) &&
        (!f.busca?.trim() || combina(`${r.alvo ?? ''} ${r.texto} ${r.motivo ?? ''}`, f.busca)),
    );
    return { total: lista.length, pagina: f.pagina, porPagina: 50, registros: structuredClone(lista.slice((f.pagina - 1) * 50, f.pagina * 50)), pessoas: LOGS_PESSOAS, assuntos: LOGS_ASSUNTOS };
  },
  async entregas() {
    return structuredClone(ENTREGAS_DO_RELATORIO);
  },
  async caixa(id) {
    const c = CAIXAS_DO_RELATORIO[id] ?? CAIXAS_DO_RELATORIO['cx-juliana'];
    if (!c) throw new Error('Caixa não encontrado');
    return structuredClone({ ...c, id });
  },
};
