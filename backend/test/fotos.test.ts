import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario, buscarPessoa } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { trocarFotoDaPessoa, trocarFotoDoProduto } from '../src/arquivos/fotosCadastro.ts';
import { lerFoto } from '../src/arquivos/fotos.ts';
import { buildApp } from '../src/app.ts';
import { acompanhar } from '../src/cardapio/cardapio.ts';
import { situacaoDasEntregas } from '../src/entregas/entregas.ts';
import { criarCategoria, criarProduto, montarCatalogo } from '../src/catalogo/catalogo.ts';
import { createDb } from '../src/db/index.ts';
import { enviarAvisosPendentes } from '../src/integracoes/eventos.ts';
import { criarPedido, mudarEtapa } from '../src/pedidos/pedidos.ts';
import { acessoTeste, limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
let dir = '';
afterAll(async () => {
  await db.destroy();
  await rm(dir, { recursive: true, force: true });
});

// Os primeiros bytes de um JPG bastam: o tipo é conferido pelo conteúdo.
const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46]).toString('base64');

let dono: Ator;
let camila: Ator;
let marcos: Ator;

beforeEach(async () => {
  await limparBanco(db);
  // Uma pasta limpa por teste, para contar os arquivos.
  if (dir) await rm(dir, { recursive: true, force: true });
  dir = await mkdtemp(join(tmpdir(), 'dc-fotos-'));
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  camila = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' })).pessoa.id);
  marcos = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Marcos', cargo: 'Entregador', perfil: 'entregador' })).pessoa.id);
});

describe('fotos (FOT-001)', () => {
  it('cada um troca a própria foto; a dos outros, só os proprietários; a antiga é apagada', async () => {
    const r = await trocarFotoDaPessoa(db, dir, camila, camila.id, { conteudo: jpg });
    expect(r.foto).toMatch(/^\/fotos\/[0-9a-f-]{36}\.jpg$/);
    expect((await buscarPessoa(db, camila.id)).foto).toBe(r.foto);
    await expect(trocarFotoDaPessoa(db, dir, camila, marcos.id, { conteudo: jpg })).rejects.toMatchObject({ code: 'sem_permissao' });
    await trocarFotoDaPessoa(db, dir, dono, camila.id, { conteudo: jpg });
    expect(await readdir(join(dir, 'fotos'))).toHaveLength(1);
    await trocarFotoDaPessoa(db, dir, dono, camila.id, null);
    expect(await readdir(join(dir, 'fotos'))).toHaveLength(0);
    expect((await buscarPessoa(db, camila.id)).foto).toBeNull();
  });

  it('só imagem passa, conferida pelo conteúdo; nome fora do padrão não abre arquivo nenhum', async () => {
    await expect(trocarFotoDaPessoa(db, dir, camila, camila.id, { conteudo: Buffer.from('%PDF-1.4').toString('base64') })).rejects.toMatchObject({ code: 'tipo_invalido' });
    expect(await lerFoto(dir, '../../etc/passwd')).toBeNull();
  });

  it('a foto do produto vai para o catálogo e abre sem login', async () => {
    const cat = await criarCategoria(db, dono, { nome: 'Bebidas' });
    const coca = await criarProduto(db, dono, { categoriaId: cat.id, nome: 'Coca-Cola 2 L', tipo: 'item', vaiCozinha: true, precos: [{ tamanhoId: null, centavos: 1400 }] });
    await expect(trocarFotoDoProduto(db, dir, marcos, coca.id, { conteudo: jpg })).rejects.toMatchObject({ code: 'sem_permissao' });
    const { foto } = await trocarFotoDoProduto(db, dir, dono, coca.id, { conteudo: jpg });
    const catalogo = await montarCatalogo(db, { canal: 'delivery', instante: new Date() });
    expect(catalogo.categorias[0]?.produtos[0]?.foto).toBe(foto);
    const app = buildApp({ db, acesso: acessoTeste, arquivosDir: dir });
    const res = await app.inject({ method: 'GET', url: foto ?? '' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('image/jpeg');
    expect((await app.inject({ method: 'GET', url: '/fotos/nao-existe.jpg' })).statusCode).toBe(404);
    await app.close();
  });

  it('o cliente vê o entregador a caminho, e o aviso de saída leva a foto dele', async () => {
    const cat = await criarCategoria(db, dono, { nome: 'Bebidas' });
    const coca = await criarProduto(db, dono, { categoriaId: cat.id, nome: 'Coca-Cola 2 L', tipo: 'item', vaiCozinha: true, precos: [{ tamanhoId: null, centavos: 1400 }] });
    const { foto } = await trocarFotoDaPessoa(db, dir, marcos, marcos.id, { conteudo: jpg });
    expect((await situacaoDasEntregas(db, dono)).entregadores.find((e) => e.id === marcos.id)?.foto).toBe(foto);
    const p = await criarPedido(db, camila, { canal: 'delivery', pagamentoCombinado: 'Pix na entrega', clienteNome: 'L', clienteTelefone: '35998124470', endereco: 'Rua A', taxaEntregaCentavos: 800, itens: [{ quantidade: 1, sabores: [coca.id] }] });
    await db.updateTable('pedido').set({ chave_publica: 'chave-de-teste-1234567' }).where('id', '=', p.id).execute();
    expect((await acompanhar(db, 'chave-de-teste-1234567')).entregador).toBeNull();
    await mudarEtapa(db, camila, p.id, 'pronto');
    await mudarEtapa(db, camila, p.id, 'entrega', { entregadorId: marcos.id });
    expect((await acompanhar(db, 'chave-de-teste-1234567')).entregador).toEqual({ nome: 'Marcos', foto });

    await db.insertInto('notificacao').values({ pedido_id: p.id, evento: 'saiu', telefone: '35998124470', situacao: 'pendente' }).execute();
    const imagens: Array<string | undefined> = [];
    await enviarAvisosPendentes(
      db,
      { enviarImagem: async (_t, imagem) => (imagens.push(imagem), 'M1'), enviarTexto: async () => 'M2' },
      'https://pedidos.exemplo.test',
      'https://pedidos.exemplo.test/api/',
    );
    expect(imagens).toEqual([`https://pedidos.exemplo.test/api${foto ?? ''}`]);
  });
});
