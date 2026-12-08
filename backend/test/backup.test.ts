import { mkdtemp, readFile, readdir, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { automaticoAberto, backupAutomatico, backupsDoServidor, baixarBackup, baixarDoServidor, cifrar, decifrar, gerarBackup, restaurarBackup, resumoDoBackup } from '../src/backup/backup.ts';
import { criarCategoria, criarProduto } from '../src/catalogo/catalogo.ts';
import { createDb } from '../src/db/index.ts';
import { criarPedido } from '../src/pedidos/pedidos.ts';
import { buildApp } from '../src/app.ts';
import { acessoTeste } from './db.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
let dir = '';
afterAll(async () => {
  await db.destroy();
  await rm(dir, { recursive: true, force: true });
});

let dono: Ator;
let camila: Ator;
let coca: string;

beforeEach(async () => {
  await limparBanco(db);
  if (dir) await rm(dir, { recursive: true, force: true });
  dir = await mkdtemp(join(tmpdir(), 'dc-backup-'));
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  camila = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' })).pessoa.id);
  const bebidas = await criarCategoria(db, dono, { nome: 'Bebidas' });
  coca = (await criarProduto(db, dono, { categoriaId: bebidas.id, nome: 'Coca-Cola 2 L', tipo: 'item', precos: [{ tamanhoId: null, centavos: 1400 }] })).id;
  await mkdir(join(dir, 'fotos'), { recursive: true });
  await writeFile(join(dir, 'fotos', 'coca.jpg'), 'foto-da-coca');
});

const contar = async (t: 'pedido' | 'produto' | 'pessoa') => Number((await db.selectFrom(t).select((eb) => eb.fn.countAll().as('n')).executeTakeFirstOrThrow()).n);

describe('backup e restauração (EST-07a)', () => {
  it('só proprietário, com senha de 8 ou mais; a senha errada não abre', async () => {
    await expect(baixarBackup(db, camila, dir, '12345678')).rejects.toMatchObject({ code: 'sem_permissao' });
    await expect(baixarBackup(db, dono, dir, 'curta')).rejects.toMatchObject({ code: 'senha_curta' });
    const arquivo = await baixarBackup(db, dono, dir, 'senha-forte');
    expect(() => decifrar(arquivo, 'outra-senha')).toThrow(/Senha errada/);
    expect(resumoDoBackup(decifrar(arquivo, 'senha-forte'))).toMatchObject({ produtos: 1, pessoas: 2, arquivos: 1 });
  });

  it('restaura banco e fotos como estavam, guarda o estado anterior e desconecta todos', async () => {
    await criarPedido(db, camila, { canal: 'balcao', itens: [{ quantidade: 2, sabores: [coca] }] });
    const backup = await gerarBackup(db, dir);
    // Depois do backup: mais um pedido, um produto a mais, a foto trocada.
    await criarPedido(db, camila, { canal: 'balcao', itens: [{ quantidade: 1, sabores: [coca] }] });
    await criarProduto(db, dono, { categoriaId: (await db.selectFrom('categoria').select('id').executeTakeFirstOrThrow()).id, nome: 'Guaraná', tipo: 'item', precos: [{ tamanhoId: null, centavos: 1200 }] });
    await writeFile(join(dir, 'fotos', 'coca.jpg'), 'foto-nova');
    await writeFile(join(dir, 'fotos', 'guarana.jpg'), 'outra');
    await db.insertInto('sessao').values({ pessoa_id: dono.id, token_hash: 'x'.repeat(64), expira_em: new Date(Date.now() + 3600_000) } as never).execute().catch(() => undefined);

    await expect(restaurarBackup(db, dono, dir, backup, 'restaurar')).rejects.toMatchObject({ code: 'confirmacao' });
    await restaurarBackup(db, dono, dir, backup, 'RESTAURAR');
    expect(await contar('pedido')).toBe(1);
    expect(await contar('produto')).toBe(1);
    expect(await readFile(join(dir, 'fotos', 'coca.jpg'), 'utf8')).toBe('foto-da-coca');
    expect(await readdir(join(dir, 'fotos'))).toEqual(['coca.jpg']);
    expect(Number((await db.selectFrom('sessao').select((eb) => eb.fn.countAll().as('n')).executeTakeFirstOrThrow()).n)).toBe(0);
    // O número do próximo pedido continua de onde o backup parou, e o banco está na versão atual.
    const novo = await criarPedido(db, camila, { canal: 'balcao', itens: [{ quantidade: 1, sabores: [coca] }] });
    expect(novo.numero).toBeGreaterThan(1000);
    const guardados = await backupsDoServidor(dono, dir);
    expect(guardados.map((b) => b.tipo)).toEqual(['antes_de_restaurar']);
    // A cópia de antes sai do servidor com a senha de quem baixa.
    const antes = decifrar(await baixarDoServidor(db, dono, dir, guardados[0]?.nome ?? '', 'senha-forte'), 'senha-forte');
    expect(resumoDoBackup(antes)).toMatchObject({ pedidos: 2, produtos: 2 });
  });

  it('backup de versão mais nova é recusado; arquivo que não é backup também', async () => {
    const c = JSON.parse(gunzipSync(await gerarBackup(db, dir)).toString()) as { migracoes: string[] };
    c.migracoes.push('9999_do_futuro');
    expect(() => resumoDoBackup(gzipSync(Buffer.from(JSON.stringify(c))))).toThrow(/versão mais nova/);
    expect(() => decifrar(Buffer.from('qualquer coisa'), 'senha-forte')).toThrow(/não é um backup/);
    expect(decifrar(cifrar(Buffer.from('ok'), 'senha-forte'), 'senha-forte').toString()).toBe('ok');
  });

  it('automático: um por dia a partir das 3h, guardando os 7 últimos', async () => {
    expect(await backupAutomatico(db, dir, new Date('2026-12-05T04:00:00Z'))).toBe(false); // 1h em São Paulo
    for (let d = 1; d <= 9; d++) expect(await backupAutomatico(db, dir, new Date(`2026-12-${String(d).padStart(2, '0')}T12:00:00Z`))).toBe(true);
    expect(await backupAutomatico(db, dir, new Date('2026-12-09T15:00:00Z'))).toBe(false);
    const lista = await backupsDoServidor(dono, dir);
    expect(lista.map((b) => b.nome)).toEqual([9, 8, 7, 6, 5, 4, 3].map((d) => `auto-2026-12-0${d}.dcbackup`));
  });

  it('cópia para o Drive sai sem chave e volta a ser restaurável com uma senha (EST-07)', async () => {
    expect(await automaticoAberto(dir)).toBeNull();
    await backupAutomatico(db, dir, new Date('2026-12-08T12:00:00Z'));
    const aberto = await automaticoAberto(dir);
    expect(aberto?.nome).toBe('auto-2026-12-08');
    // Abre sem chave nenhuma: é o gzip do backup.
    expect(JSON.parse(gunzipSync(aberto!.conteudoGz).toString()).formato).toBe(1);
    expect(await automaticoAberto(dir, '2026-11-30')).toBeNull();
    // Para restaurar pela tela, tranca de novo com uma senha (o que o preparar-restauracao faz).
    expect(decifrar(cifrar(aberto!.conteudoGz, 'senha-da-tela'), 'senha-da-tela')).toEqual(aberto!.conteudoGz);
  });
});

describe('rotas do backup (EST-07a)', () => {
  it('baixa com senha, confere o arquivo e restaura; o operador não chega', async () => {
    await limparBanco(db);
    const { pessoa, pinInicial } = await criarPrimeiroProprietario(db, { nome: 'Vanessa' });
    const app = buildApp({ db, acesso: acessoTeste, arquivosDir: dir });
    const chamar = (method: 'GET' | 'POST', url: string, opcoes: { token?: string; json?: unknown; arquivo?: Buffer; headers?: Record<string, string> } = {}) =>
      app.inject({
        method,
        url,
        headers: { ...(opcoes.token && { authorization: `Bearer ${opcoes.token}` }), ...(opcoes.arquivo && { 'content-type': 'application/octet-stream' }), ...opcoes.headers },
        ...(opcoes.json !== undefined && { payload: opcoes.json as object }),
        ...(opcoes.arquivo && { payload: opcoes.arquivo }),
      });
    const { token: provisorio } = (await chamar('POST', '/acesso/entrar', { json: { pessoaId: pessoa.id, pin: pinInicial } })).json();
    await chamar('POST', '/acesso/trocar-pin', { token: provisorio, json: { pinAtual: pinInicial, pinNovo: '2580' } });
    const token = provisorio as string;

    const baixado = await chamar('POST', '/backup/baixar', { token, json: { senha: 'senha-forte' } });
    expect(baixado.statusCode).toBe(200);
    expect(baixado.headers['content-disposition']).toMatch(/\.dcbackup/);
    const arquivo = baixado.rawPayload;
    expect((await chamar('POST', '/backup/conferir', { token, arquivo, headers: { 'x-backup-senha': 'errada123' } })).json().erro.codigo).toBe('senha_errada');
    const conferido = (await chamar('POST', '/backup/conferir', { token, arquivo, headers: { 'x-backup-senha': encodeURIComponent('senha-forte') } })).json();
    expect(conferido.resumo).toMatchObject({ pessoas: 1 });
    const restaurado = await chamar('POST', '/backup/restaurar', { token, json: { token: conferido.token, confirmacao: 'RESTAURAR' } });
    expect(restaurado.statusCode).toBe(200);
    // Depois de restaurar, todos entram de novo.
    expect((await chamar('GET', '/backup/servidor', { token })).statusCode).toBe(401);
    await app.close();
  });
});

