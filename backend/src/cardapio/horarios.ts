import { z } from 'zod';
import { horaLocal } from '../catalogo/preco.ts';

/**
 * Horários de funcionamento (C-05, C-Q16.1): turnos com início e fim, os turnos de cada dia da
 * semana e um calendário de datas especiais que prevalece sobre a semana. Fim antes do início
 * passa da meia-noite. Horas no fuso de São Paulo.
 */
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');

export const horariosSchema = z.object({
  turnos: z.array(z.object({ id: z.string().min(1), nome: z.string().trim().min(1), inicio: hora, fim: hora })).min(1),
  /** 0 = domingo ... 6 = sábado → ids dos turnos abertos. */
  dias: z.partialRecord(z.enum(['0', '1', '2', '3', '4', '5', '6']), z.array(z.string())),
  especiais: z
    .array(
      z.object({
        data: z.iso.date(),
        /** Turnos abertos nesta data; vazio = fechado. */
        turnos: z.array(z.string()),
        motivo: z.string().trim().min(1),
      }),
    )
    .default([]),
});
export type Horarios = z.output<typeof horariosSchema>;

const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

function turnosDoDia(h: Horarios, data: string, diaSemana: number): string[] {
  const especial = h.especiais.find((e) => e.data === data);
  return especial ? especial.turnos : (h.dias[String(diaSemana) as keyof Horarios['dias']] ?? []);
}

const ontem = (data: string) => new Date(Date.parse(`${data}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

export interface Situacao {
  aberto: boolean;
  /** Turno aberto agora e quando termina ("23:30"). */
  turno: { id: string; nome: string; ate: string } | null;
  /** Motivo de uma data especial que fecha hoje. */
  motivo: string | null;
}

/** Aberto agora? Considera o turno de ontem que passa da meia-noite. */
export function situacaoDoHorario(h: Horarios, instante: Date): Situacao {
  const { data, diaSemana, hora: agora } = horaLocal(instante);
  const m = minutos(agora.slice(0, 5));
  const candidatos: Array<{ id: string; nome: string; ate: string; dentro: boolean }> = [];
  for (const id of turnosDoDia(h, data, diaSemana)) {
    const t = h.turnos.find((x) => x.id === id);
    if (!t) continue;
    const ini = minutos(t.inicio);
    const fim = minutos(t.fim);
    candidatos.push({ id: t.id, nome: t.nome, ate: t.fim, dentro: fim > ini ? m >= ini && m < fim : m >= ini });
  }
  for (const id of turnosDoDia(h, ontem(data), (diaSemana + 6) % 7)) {
    const t = h.turnos.find((x) => x.id === id);
    if (t && minutos(t.fim) < minutos(t.inicio) && m < minutos(t.fim)) candidatos.push({ id: t.id, nome: t.nome, ate: t.fim, dentro: true });
  }
  const atual = candidatos.find((c) => c.dentro);
  const especial = h.especiais.find((e) => e.data === data);
  return { aberto: !!atual, turno: atual ? { id: atual.id, nome: atual.nome, ate: atual.ate } : null, motivo: especial && !especial.turnos.length ? especial.motivo : null };
}

/**
 * CAR-005: fechado agora, o próximo turno de hoje (pelo início); depois do último, o primeiro de
 * amanhã. Serve para o cardápio já priorizar o que vai abrir.
 */
export function proximoTurno(h: Horarios, instante: Date): string | undefined {
  const { data, diaSemana, hora } = horaLocal(instante);
  const m = minutos(hora.slice(0, 5));
  const hoje = turnosDoDia(h, data, diaSemana)
    .map((id) => h.turnos.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => !!t)
    .sort((a, b) => minutos(a.inicio) - minutos(b.inicio));
  const depois = hoje.find((t) => minutos(t.inicio) > m);
  if (depois) return depois.id;
  const amanha = new Date(Date.parse(`${data}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return turnosDoDia(h, amanha, (diaSemana + 1) % 7)
    .map((id) => h.turnos.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => !!t)
    .sort((a, b) => minutos(a.inicio) - minutos(b.inicio))[0]?.id;
}

/**
 * Aviso do cardápio (decisão de 03/12/2026): as datas especiais de hoje até `dias` adiante, com os
 * turnos que abrem (vazio = fechado), para o cliente saber antes.
 */
export function proximasDatas(h: Horarios, instante: Date, dias = 7): Array<{ data: string; motivo: string; turnos: string[] }> {
  const hoje = horaLocal(instante).data;
  const ate = new Date(Date.parse(`${hoje}T12:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
  return h.especiais
    .filter((e) => e.data >= hoje && e.data <= ate)
    .sort((a, b) => a.data.localeCompare(b.data))
    .map((e) => ({ data: e.data, motivo: e.motivo, turnos: e.turnos.map((id) => h.turnos.find((t) => t.id === id)?.nome ?? id) }));
}
