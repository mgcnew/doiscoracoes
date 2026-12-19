import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>) {
  await sql`create table escala_trabalho (
    pessoa_id uuid not null references pessoa(id),
    data date not null, turno text not null check (turno in ('almoco','noite')),
    semanal boolean not null, funcao text not null,
    primary key (pessoa_id, data, turno, semanal)
  )`.execute(db);
  await sql`create table presenca_turno (
    pessoa_id uuid not null references pessoa(id),
    data date not null, turno text not null check (turno in ('almoco','noite')),
    estado text not null check (estado in ('presente','falta','substituido')),
    funcao text not null, substitui uuid references pessoa(id),
    conta_id uuid references conta_pagar(id),
    autor_id uuid not null references pessoa(id), entrada timestamptz not null default now(),
    primary key (pessoa_id, data, turno),
    unique (substitui, data, turno)
  )`.execute(db);
}

export async function down(db: Kysely<unknown>) {
  await db.schema.dropTable('presenca_turno').execute();
  await db.schema.dropTable('escala_trabalho').execute();
}
