import { sql, type Kysely } from 'kysely';

/**
 * CAT-001 (decisões do proprietário de 11/12/2026): cada categoria escolhe os seus tamanhos
 * (Broto e Tradicional nas pizzas, Individual e Reforçada no almoço, as embalagens nas bebidas).
 * O tipo "tamanhos" tem preço por tamanho sem meio a meio; "pizza" continua com meio a meio.
 * O que já está cadastrado é acertado aqui: a marmita cadastrada como pizza vira "tamanhos", e
 * fora das pizzas o Broto passa a Individual e o Tradicional a Reforçada, com os mesmos preços.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('categoria_tamanho')
    .addColumn('categoria_id', 'uuid', (col) => col.notNull().references('categoria.id').onDelete('cascade'))
    .addColumn('tamanho_id', 'uuid', (col) => col.notNull().references('tamanho.id').onDelete('cascade'))
    .addPrimaryKeyConstraint('categoria_tamanho_pk', ['categoria_id', 'tamanho_id'])
    .execute();
  await sql`alter table produto drop constraint produto_tipo_check`.execute(db);
  await sql`alter table produto add constraint produto_tipo_check check (tipo in ('pizza', 'tamanhos', 'item', 'peso'))`.execute(db);

  // As pizzas ficam com os tamanhos de hoje; as outras categorias, com os que os produtos delas usam.
  await sql`insert into categoria_tamanho (categoria_id, tamanho_id)
    select c.id, t.id from categoria c cross join tamanho t where c.nome ilike '%pizza%' and t.ativo
    on conflict do nothing`.execute(db);
  await sql`insert into categoria_tamanho (categoria_id, tamanho_id)
    select distinct p.categoria_id, v.tamanho_id from variacao v join produto p on p.id = v.produto_id
    where v.tamanho_id is not null and v.ativo and p.ativo
    on conflict do nothing`.execute(db);
  // Fora das pizzas não há meio a meio.
  await sql`update produto p set tipo = 'tamanhos' from categoria c where c.id = p.categoria_id and p.tipo = 'pizza' and c.nome not ilike '%pizza%'`.execute(db);

  // Almoço: Broto → Individual e Tradicional → Reforçada nas categorias que não são pizza nem bebida.
  const almoco = sql`select c.id from categoria c where c.nome not ilike '%pizza%' and c.nome not ilike '%bebida%'`;
  const usa = await sql<{ n: number }>`select count(*)::int as n from variacao v join produto p on p.id = v.produto_id join tamanho t on t.id = v.tamanho_id
    where p.categoria_id in (${almoco}) and t.nome in ('Broto', 'Tradicional')`.execute(db);
  if (usa.rows[0]?.n) {
    await sql`insert into tamanho (nome, ordem) values ('Individual', 100), ('Reforçada', 101) on conflict (nome) do nothing`.execute(db);
    for (const [de, para] of [
      ['Broto', 'Individual'],
      ['Tradicional', 'Reforçada'],
    ] as const) {
      await sql`update variacao v set tamanho_id = (select id from tamanho where nome = ${para})
        from produto p where p.id = v.produto_id and p.categoria_id in (${almoco}) and v.tamanho_id = (select id from tamanho where nome = ${de})`.execute(db);
      await sql`delete from categoria_tamanho where categoria_id in (${almoco}) and tamanho_id = (select id from tamanho where nome = ${de})`.execute(db);
      await sql`insert into categoria_tamanho (categoria_id, tamanho_id)
        select distinct p.categoria_id, v.tamanho_id from variacao v join produto p on p.id = v.produto_id
        where p.categoria_id in (${almoco}) and v.tamanho_id = (select id from tamanho where nome = ${para})
        on conflict do nothing`.execute(db);
    }
  }

  // Bebidas: as embalagens, ligadas às categorias de bebida (cada bebida passa a escolher a dela).
  await sql`insert into tamanho (nome, ordem) values ('Lata 350 ml', 200), ('Garrafa 600 ml', 201), ('Garrafa 2 L', 202) on conflict (nome) do nothing`.execute(db);
  await sql`insert into categoria_tamanho (categoria_id, tamanho_id)
    select c.id, t.id from categoria c cross join tamanho t where c.nome ilike '%bebida%' and t.nome in ('Lata 350 ml', 'Garrafa 600 ml', 'Garrafa 2 L')
    on conflict do nothing`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`update produto set tipo = 'pizza' where tipo = 'tamanhos'`.execute(db);
  await sql`alter table produto drop constraint produto_tipo_check`.execute(db);
  await sql`alter table produto add constraint produto_tipo_check check (tipo in ('pizza', 'item', 'peso'))`.execute(db);
  await db.schema.dropTable('categoria_tamanho').execute();
}
