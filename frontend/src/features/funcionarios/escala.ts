import { services } from '@/services';
import { api } from '@/services/http/client';
import type { StaffUser } from '@/domain/user';

export const hojeLocal = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
export const somar = (data: string, dias: number) => new Date(Date.parse(data) + dias * 86400000).toISOString().slice(0, 10);
export const diaSemana = (data: string) => new Date(data).getUTCDay();
export const descanso = (f: string) => ['Sem escala', 'Folga', 'Férias'].includes(f);
export const ESCALA_ALTERADA = 'dc:escala-alterada';
export const turnos = { almoco: 'Almoço', noite: 'Noite' };
export type Turno = keyof typeof turnos;
export interface Horario {
  data: string; turno: Turno; previsto: string; semanal?: boolean;
  estado?: 'presente' | 'falta' | 'substituido'; realizado?: string; outro?: string; entrada?: string;
}
export interface Pessoa { id: string; nome: string; cargo: string; entrega: boolean; turnos: Horario[] }
export const deFolga = (h: Horario) => h.previsto === 'Folga' && !h.estado;
export function folgasDoDia(pessoas: Pessoa[], data: string) {
  return pessoas.flatMap(p => {
    const folgas = p.turnos.filter(h => h.data === data && deFolga(h));
    const primeira = folgas[0];
    if (!primeira) return [];
    return [{ id: p.id, nome: p.nome, periodo: folgas.length === 2 ? 'Dia inteiro' : turnos[primeira.turno] }];
  });
}

interface Semana { hoje: string; pessoas: Pessoa[] }
export interface Mudanca {
  pessoa: string; data: string; turno: Turno; acao: 'planejar' | 'restaurar' | 'presente' | 'falta';
  funcao?: string; semanal?: boolean; substituto?: string;
}

// Dados de demonstração permanecem somente nesta sessão.
let planos: Mudanca[] = [];
const presencas = new Map<string, Partial<Horario>>();
const chave = (id: string, data: string, turno: Turno) => [id, data, turno].join('/');
export async function carregarSemana(inicio: string, user: StaffUser): Promise<Semana> {
  if (!services.funcionarios.demo) return api<Semana>('GET', '/escala?inicio=' + inicio);
  const equipe = (await services.funcionarios.listar()).filter(f => f.ativo);
  const gestao = ['proprietario', 'gerente', 'caixa'].includes(user.profile);
  const pessoas = gestao ? equipe : [equipe.find(f => f.id === user.id) ?? { id: user.id, nome: user.name, funcao: user.roleLabel, perfil: user.profile }];
  return { hoje: hojeLocal(), pessoas: pessoas.map(p => ({
    id: p.id, nome: p.nome, cargo: p.funcao, entrega: p.perfil === 'entregador',
    turnos: Array.from({ length: 7 }, (_, i) => somar(inicio, i)).flatMap(data =>
      (['almoco', 'noite'] as const).map(turno => {
        const plano = planos.filter(x => x.pessoa === p.id && x.turno === turno &&
          (x.semanal ? x.data <= data && diaSemana(x.data) === diaSemana(data) : x.data === data))
          .sort((a,b) => Number(a.semanal) - Number(b.semanal) || b.data.localeCompare(a.data))[0];
        return { turno, data, previsto: plano?.funcao ?? 'Sem escala', semanal: plano?.semanal, ...presencas.get(chave(p.id, data, turno)) };
      })),
  })) };
}

export async function salvarTurno(d: Mudanca, pessoas: Pessoa[]) {
  if (!services.funcionarios.demo) return api('PUT', '/escala', d);
  const k = chave(d.pessoa, d.data, d.turno);
  if (d.acao === 'planejar' || d.acao === 'restaurar') {
    planos = planos.filter(x => chave(x.pessoa, x.data, x.turno) !== k || (x.semanal && !d.semanal));
    if (d.acao === 'planejar') planos.push(d);
    return;
  }
  const entrada = new Date().toISOString();
  const nome = (id: string) => pessoas.find(p => p.id === id)?.nome;
  if (d.substituto) presencas.set(k, { estado: 'substituido', outro: nome(d.substituto), entrada });
  presencas.set(chave(d.substituto ?? d.pessoa, d.data, d.turno), { estado: d.acao, realizado: d.funcao, entrada, outro: d.substituto ? nome(d.pessoa) : undefined });
}
