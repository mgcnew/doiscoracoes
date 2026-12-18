import { z } from 'zod';
import type { Kysely } from 'kysely';
import type { Database, Pessoa } from '../db/schema.ts';
import { horariosSchema, situacaoDoHorario } from '../cardapio/horarios.ts';
import { ErroDeRegra } from '../erros.ts';
import type { Perfil, Permissao } from './permissoes.ts';

/**
 * Escala por turno: a mesma pessoa atende no almoço e entrega à noite (ou faz as duas coisas),
 * com um cadastro só. Sem escala, vale o perfil do cadastro, como sempre.
 */
const funcao = z.enum(['atendente', 'entregador', 'ambos', 'folga']);
export const escalaSchema = z
  .object({ almoco: funcao, noite: funcao })
  .refine(
    (e) => [e.almoco, e.noite].includes('ambos') || (new Set([e.almoco, e.noite]).size === 2 && e.almoco !== 'folga' && e.noite !== 'folga'),
    'Inclua atendimento e entrega na escala.',
  );
export type Escala = z.infer<typeof escalaSchema>;
export type TurnoEscala = keyof Escala;

/** Tolerância da escala: entra 1 hora antes do turno e termina entregas e acerto até 2 horas depois. */
const ANTES_MS = 60 * 60_000;
const DEPOIS_MS = 2 * 60 * 60_000;

export function validarEscala(perfil: Perfil, escala?: Escala | null) {
  if (escala && perfil !== 'atendente' && perfil !== 'entregador') throw new ErroDeRegra('escala_invalida', 'A escala combina atendimento e entrega.');
  return escala ?? null;
}

/**
 * Os turnos que valem agora para a escala, em ordem de preferência: o turno em andamento, o que
 * terminou há até 2 horas e o que começa em até 1 hora. Vazio: longe de qualquer turno.
 */
export async function turnosVigentes(db: Kysely<Database>, agora = new Date()): Promise<TurnoEscala[]> {
  const h = await db.selectFrom('parametro').select('valor').where('chave', '=', 'horarios').executeTakeFirst();
  if (!h) return [];
  const horarios = horariosSchema.parse(h.valor);
  const turnos: TurnoEscala[] = [];
  for (const instante of [agora, new Date(agora.getTime() - DEPOIS_MS), new Date(agora.getTime() + ANTES_MS)]) {
    const id = situacaoDoHorario(horarios, instante).turno?.id;
    if ((id === 'almoco' || id === 'noite') && !turnos.includes(id)) turnos.push(id);
  }
  return turnos;
}

/** A função da pessoa agora: com escala, a do primeiro turno vigente em que ela trabalha. */
export function funcaoAtual(p: Pick<Pessoa, 'perfil' | 'escala'>, turnos: TurnoEscala[]): Perfil | 'ambos' | 'folga' {
  if (!p.escala) return p.perfil;
  const escala = p.escala;
  return turnos.map((t) => escala[t]).find((f) => f !== 'folga') ?? 'folga';
}

export function acessoNaEscala(p: Pick<Pessoa, 'perfil' | 'escala'>, permissoes: Permissao[], turnos: TurnoEscala[]) {
  const f = funcaoAtual(p, turnos);
  if (f === 'folga') throw new ErroDeRegra('fora_da_escala', 'Você está fora do seu turno de trabalho.', 403);
  const perfil: Perfil = f === 'ambos' ? 'atendente' : f;
  return {
    perfil,
    entregaSimultanea: f === 'ambos',
    // No turno de entrega, quem tem escala fica só com o que o entregador tem (e o acesso externo).
    permissoes: p.escala && f === 'entregador' ? permissoes.filter((x) => x === 'acesso_externo') : permissoes,
  };
}

/** Quem pode levar um delivery agora: entregadores e, com escala, quem está no turno de entrega. */
export async function disponiveisParaEntrega(db: Kysely<Database>, agora = new Date()) {
  const pessoas = await db
    .selectFrom('pessoa')
    .select(['id', 'nome', 'apelido', 'foto', 'perfil', 'escala'])
    .where('ativo', '=', true)
    .where((eb) => eb.or([eb('perfil', '=', 'entregador'), eb('escala', 'is not', null)]))
    .orderBy('nome')
    .execute();
  const turnos = pessoas.some((p) => p.escala) ? await turnosVigentes(db, agora) : [];
  return pessoas
    .filter((p) => {
      const f = funcaoAtual(p, turnos);
      return f === 'ambos' || f === 'entregador';
    })
    .map(({ id, nome, apelido, foto }) => ({ id, nome, apelido, foto }));
}
