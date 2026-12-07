import { sql, type Kysely } from 'kysely';

/**
 * FUN-004 (decisões do proprietário de 07/12/2026): pagar o salário descontando o que o funcionário
 * deve (adiantamentos e consumos). O desconto entra no pagamento da conta com a origem "desconto",
 * sem dinheiro saindo, e vira um acerto no saldo dele, ligado ao pagamento. Desfazer o pagamento
 * lança o acerto ao contrário (valor negativo, ligado ao original), e o saldo volta.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table conta_pagar_pagamento drop constraint conta_pagar_pagamento_origem_check`.execute(db);
  await sql`alter table conta_pagar_pagamento add constraint conta_pagar_pagamento_origem_check check (origem in ('conta', 'caixa', 'desconto'))`.execute(db);

  await db.schema
    .alterTable('adiantamento')
    .addColumn('conta_pagar_pagamento_id', 'uuid', (col) => col.references('conta_pagar_pagamento.id').unique())
    .addColumn('estorna_id', 'uuid', (col) => col.references('adiantamento.id').unique())
    .execute();
  await sql`alter table adiantamento drop constraint adiantamento_valor_centavos_check`.execute(db);
  await sql`alter table adiantamento add constraint adiantamento_valor_centavos_check check (valor_centavos > 0 or (tipo = 'acerto' and estorna_id is not null and valor_centavos < 0))`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table adiantamento drop constraint adiantamento_valor_centavos_check`.execute(db);
  await sql`delete from adiantamento where estorna_id is not null`.execute(db);
  await sql`alter table adiantamento add constraint adiantamento_valor_centavos_check check (valor_centavos > 0)`.execute(db);
  await db.schema.alterTable('adiantamento').dropColumn('estorna_id').dropColumn('conta_pagar_pagamento_id').execute();
  await sql`alter table conta_pagar_pagamento drop constraint conta_pagar_pagamento_origem_check`.execute(db);
  await sql`alter table conta_pagar_pagamento add constraint conta_pagar_pagamento_origem_check check (origem in ('conta', 'caixa'))`.execute(db);
}
