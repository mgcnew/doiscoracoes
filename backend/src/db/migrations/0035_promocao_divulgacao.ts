import { sql, type Kysely } from 'kysely';

/**
 * PRM-001: promoção com imagem no carrossel do cardápio, link (produto ou categoria) e o tipo
 * "Só divulgação" (sem desconto, valor zero e alvos opcionais).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table promocao drop constraint if exists promocao_tipo_check`.execute(db);
  await sql`alter table promocao drop constraint if exists promocao_valor_check`.execute(db);
  await sql`alter table promocao add constraint promocao_tipo_check check (tipo in ('percentual', 'preco_fixo', 'divulgacao'))`.execute(db);
  await sql`alter table promocao add constraint promocao_valor_check check ((tipo = 'divulgacao' and valor = 0) or (tipo <> 'divulgacao' and valor > 0))`.execute(db);
  await db.schema
    .alterTable('promocao')
    .addColumn('imagem', 'text')
    // Ao tocar no cardápio: nulo = o produto da promoção; 'nenhum' = só o aviso.
    .addColumn('link_tipo', 'text', (col) => col.check(sql`link_tipo in ('produto', 'categoria', 'nenhum')`))
    .addColumn('link_id', 'uuid')
    .execute();
  await sql`alter table promocao add constraint promocao_link check ((link_tipo in ('produto', 'categoria')) = (link_id is not null))`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table promocao drop constraint promocao_link`.execute(db);
  await db.schema.alterTable('promocao').dropColumn('imagem').dropColumn('link_tipo').dropColumn('link_id').execute();
}
