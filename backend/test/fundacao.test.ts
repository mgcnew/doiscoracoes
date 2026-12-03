import { sql } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { registrarAuditoria } from '../src/auditoria.ts';
import { loadConfig } from '../src/config.ts';
import { createDb } from '../src/db/index.ts';
import { migrateToLatest } from '../src/db/migrate.ts';
import { acessoTeste, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
const app = buildApp({ db, acesso: acessoTeste });

afterAll(async () => {
  await app.close();
  await db.destroy();
});

describe('saúde', () => {
  it('responde ok quando o banco responde, com request id', async () => {
    const res = await app.inject({ method: 'GET', url: '/saude' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', banco: 'ok' });
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('responde 503 quando o banco não responde', async () => {
    const semBanco = createDb('postgres://ninguem:x@127.0.0.1:1/nada');
    const appSemBanco = buildApp({ db: semBanco, acesso: acessoTeste });
    const res = await appSemBanco.inject({ method: 'GET', url: '/saude' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ status: 'erro', banco: 'indisponivel' });
    await appSemBanco.close();
    await semBanco.destroy();
  });

  it('rota desconhecida devolve 404 no formato padrão', async () => {
    const res = await app.inject({ method: 'GET', url: '/nao-existe' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ erro: { codigo: 'nao_encontrado', mensagem: 'Rota não encontrada' } });
  });
});

describe('migrações', () => {
  it('rodar de novo não aplica nada', async () => {
    expect(await migrateToLatest(db)).toEqual([]);
  });
});

describe('auditoria (invariante 9)', () => {
  it('grava autor, autorizador, motivo, antes e depois na mesma transação da operação', async () => {
    const id = await db.transaction().execute((trx) =>
      registrarAuditoria(trx, {
        autor_id: 'pessoa-1',
        autorizador_id: 'pessoa-2',
        acao: 'desconto.aplicar',
        entidade: 'pedido',
        entidade_id: '1049',
        motivo: 'cliente antigo',
        antes: { totalCentavos: 6490 },
        depois: { totalCentavos: 5990 },
      }),
    );
    const row = await db.selectFrom('auditoria').selectAll().where('id', '=', id).executeTakeFirstOrThrow();
    expect(row).toMatchObject({
      autor_id: 'pessoa-1',
      autorizador_id: 'pessoa-2',
      motivo: 'cliente antigo',
      antes: { totalCentavos: 6490 },
      depois: { totalCentavos: 5990 },
    });
    expect(typeof row.id).toBe('number');
    expect(row.ocorrido_em).toBeInstanceOf(Date);
  });

  it('desfazer a operação desfaz a auditoria junto', async () => {
    const antes = await contar();
    await expect(
      db.transaction().execute(async (trx) => {
        await registrarAuditoria(trx, { acao: 'teste', entidade: 'teste' });
        throw new Error('operação falhou');
      }),
    ).rejects.toThrow('operação falhou');
    expect(await contar()).toBe(antes);
  });

  it('o banco recusa alterar ou apagar registros', async () => {
    await registrarAuditoria(db, { acao: 'teste', entidade: 'teste' });
    await expect(db.updateTable('auditoria').set({ motivo: 'outro' }).execute()).rejects.toThrow(
      /só aceita inserção/,
    );
    await expect(db.deleteFrom('auditoria').execute()).rejects.toThrow(/só aceita inserção/);
    await expect(sql`truncate auditoria`.execute(db)).rejects.toThrow(/só aceita inserção/);
  });
});

describe('configuração', () => {
  it('aplica os padrões e exige DATABASE_URL', () => {
    expect(loadConfig({ DATABASE_URL: 'postgres://u:p@h:5432/d' })).toEqual({
      DATABASE_URL: 'postgres://u:p@h:5432/d',
      HOST: '127.0.0.1',
      PORT: 3333,
      LOG_LEVEL: 'info',
      SESSAO_HORAS: 12,
      PIN_TENTATIVAS: 5,
      PIN_BLOQUEIO_MINUTOS: 15,
      CONFIAR_PROXY: false,
      ARQUIVOS_DIR: 'arquivos',
    });
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
    expect(() => loadConfig({ DATABASE_URL: 'mysql://u:p@h/d' })).toThrow(/Configuração inválida/);
  });
});

async function contar(): Promise<number> {
  const { n } = await db
    .selectFrom('auditoria')
    .select((eb) => eb.fn.countAll<number>().as('n'))
    .executeTakeFirstOrThrow();
  return n;
}
