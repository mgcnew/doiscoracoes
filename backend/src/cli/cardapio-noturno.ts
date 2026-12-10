import { carregarAtor } from '../acesso/pessoas.ts';
import { loadConfig } from '../config.ts';
import { createDb } from '../db/index.ts';
import { migrateToLatest } from '../db/migrate.ts';
import { carregarCardapioNoturno } from '../catalogo/cardapioNoturno.ts';

/**
 * CAR-006 (e): sobe o cardápio noturno de pizzas (65 sabores e 5 bordas), em nome do primeiro
 * proprietário ativo, com auditoria. Pode rodar de novo: atualiza em vez de duplicar.
 * No Docker: docker compose exec api node src/cli/cardapio-noturno.ts
 */
const db = createDb(loadConfig().DATABASE_URL);
try {
  await migrateToLatest(db);
  const dono = await db.selectFrom('pessoa').select('id').where('perfil', '=', 'proprietario').where('ativo', '=', true).orderBy('criado_em').executeTakeFirst();
  if (!dono) throw new Error('Nenhum proprietário ativo');
  const r = await carregarCardapioNoturno(db, await carregarAtor(db, dono.id));
  console.log(`Pizzas: ${r.criadas} criadas, ${r.atualizadas} atualizadas.`);
  console.log(`Bordas: ${r.bordasCriadas} criadas, ${r.bordasAtualizadas} atualizadas.`);
  if (r.desativadas.length) console.log(`Desativadas (teste): ${r.desativadas.join(', ')}.`);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
