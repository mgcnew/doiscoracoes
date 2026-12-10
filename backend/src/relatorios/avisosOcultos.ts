import type { Kysely } from 'kysely';
import { z } from 'zod';
import type { Ator } from '../acesso/permissoes.ts';
import type { Database } from '../db/schema.ts';

/**
 * AVI-002: limpar e "lembrar mais tarde" nos avisos do sino, de cada pessoa (vale em todos os
 * aparelhos dela). Limpo: some até entrar um item novo no aviso. Adiado: volta na hora escolhida.
 * O painel "Precisa de atenção" continua mostrando tudo; só o sino esconde.
 */

const avisoSchema = z.object({
  tipo: z.string().min(1).max(40),
  itens: z.array(z.string().max(80)).max(500),
  /** Nulo: limpo. Com data: volta nessa hora. */
  ate: z.iso.datetime({ offset: true }).nullable(),
});
export const ocultarSchema = z.object({
  avisos: z.array(avisoSchema).max(30).default([]),
  /** "Mostrar de novo": tira o que estava escondido nesses tipos. */
  mostrar: z.array(z.string().min(1).max(40)).max(30).default([]),
});

export interface AvisoOculto {
  tipo: string;
  itens: string[];
  ate: string | null;
}

/** Os que ainda valem agora (adiado que já passou da hora não conta). */
export async function avisosOcultos(db: Kysely<Database>, pessoaId: string, instante = new Date()): Promise<AvisoOculto[]> {
  const linhas = await db
    .selectFrom('aviso_oculto')
    .select(['tipo', 'itens', 'ate'])
    .where('pessoa_id', '=', pessoaId)
    .where((eb) => eb.or([eb('ate', 'is', null), eb('ate', '>', instante)]))
    .execute();
  return linhas.map((l) => ({ tipo: l.tipo, itens: l.itens, ate: l.ate?.toISOString() ?? null }));
}

export async function ocultarAvisos(db: Kysely<Database>, ator: Ator, entrada: unknown, instante = new Date()): Promise<AvisoOculto[]> {
  const { avisos, mostrar } = ocultarSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    if (mostrar.length) await trx.deleteFrom('aviso_oculto').where('pessoa_id', '=', ator.id).where('tipo', 'in', mostrar).execute();
    for (const a of avisos) {
      const valores = { pessoa_id: ator.id, tipo: a.tipo, itens: [...new Set(a.itens)], ate: a.ate ? new Date(a.ate) : null };
      await trx
        .insertInto('aviso_oculto')
        .values(valores)
        .onConflict((oc) => oc.columns(['pessoa_id', 'tipo']).doUpdateSet({ itens: valores.itens, ate: valores.ate }))
        .execute();
    }
  });
  return avisosOcultos(db, ator.id, instante);
}
