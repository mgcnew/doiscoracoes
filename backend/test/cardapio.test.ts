import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { acompanhar, cardapioPublico, criarPedidoDoCardapio, definirHorarios, horarios, maisPedidos } from '../src/cardapio/cardapio.ts';
import { situacaoDoHorario, type Horarios } from '../src/cardapio/horarios.ts';
import { alterarProduto, criarCategoria, criarProduto, criarTamanho, definirDisponivel, montarCatalogo } from '../src/catalogo/catalogo.ts';
import { codigosDasMesas, pedirPelaMesa } from '../src/mesas/mesaQr.ts';
import { adicionarEndereco, alterarEnderecoDoCliente, bloquearCliente, cadastrarCliente, definirCredito, listarClientes, removerEnderecoDoCliente } from '../src/clientes/clientes.ts';
import { createDb } from '../src/db/index.ts';
import { converterEmFiado } from '../src/pagamentos/pagamentos.ts';
import { criarPedido, mudarEtapa, normalizarTelefone } from '../src/pedidos/pedidos.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());

// Quarta, 02/12/2026: 20h e 16h em São Paulo.
const quartaNoite = new Date('2026-12-02T23:00:00Z');
const quartaTarde = new Date('2026-12-02T19:00:00Z');

let dono: Ator;
let camila: Ator;
let calabresa: string;
let grande: string;
let coca: string;
let n = 0;
const chave = () => `cardapio-${++n}-${Date.now()}-abcdef`;

const H: Horarios = {
  turnos: [
    { id: 'almoco', nome: 'Almoço', inicio: '11:00', fim: '15:00' },
    { id: 'noite', nome: 'Noite', inicio: '18:00', fim: '00:30' },
  ],
  dias: { '2': ['noite'], '3': ['almoco', 'noite'] },
  especiais: [{ data: '2026-12-25', turnos: [], motivo: 'Natal' }],
};

beforeEach(async () => {
  await limparBanco(db);
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  camila = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' })).pessoa.id);
  const pizzas = await criarCategoria(db, dono, { nome: 'Pizzas' });
  grande = (await criarTamanho(db, dono, { nome: 'Grande' })).id;
  calabresa = (await criarProduto(db, dono, { categoriaId: pizzas.id, nome: 'Calabresa', tipo: 'pizza', precos: [{ tamanhoId: grande, centavos: 6490 }] })).id;
  coca = (await criarProduto(db, dono, { categoriaId: pizzas.id, nome: 'Coca-Cola 2 L', tipo: 'item', precos: [{ tamanhoId: null, centavos: 1400 }] })).id;
  await definirHorarios(db, dono, H);
  await db.updateTable('parametro').set({ valor: 'false' }).where('chave', '=', 'cardapio_confirmacao_automatica').execute();
});

describe('horários (C-05, C-Q16.1)', () => {
  it('aberto no turno do dia; turno que passa da meia-noite vale na madrugada; data especial prevalece', () => {
    expect(situacaoDoHorario(H, quartaNoite)).toMatchObject({ aberto: true, turno: { id: 'noite', ate: '00:30' } });
    expect(situacaoDoHorario(H, quartaTarde)).toMatchObject({ aberto: false, turno: null });
    // Quinta 00h10: ainda o turno da noite de quarta.
    expect(situacaoDoHorario(H, new Date('2026-12-03T03:10:00Z')).aberto).toBe(true);
    // Sexta 25/12 20h: Natal, fechado.
    expect(situacaoDoHorario(H, new Date('2026-12-25T23:00:00Z'))).toMatchObject({ aberto: false, motivo: 'Natal' });
  });

  it('sem a permissão do dia a dia não muda (CFG-001); turno inexistente é recusado', async () => {
    await expect(definirHorarios(db, camila, H)).rejects.toMatchObject({ code: 'sem_permissao' });
    await expect(definirHorarios(db, { ...camila, permissoes: new Set([...camila.permissoes, 'cfg_dia_a_dia']) }, H)).resolves.toBeTruthy();
    await expect(definirHorarios(db, dono, { ...H, dias: { '1': ['madrugada'] } })).rejects.toMatchObject({ code: 'turno_invalido' });
    expect((await horarios(db)).especiais[0]!.motivo).toBe('Natal');
  });
});

const pedido = (extra: Partial<Parameters<typeof criarPedidoDoCardapio>[1]> = {}) => ({
  chave: chave(),
  modo: 'delivery' as const,
  nome: 'Luciana',
  telefone: '(35) 99812-4470',
  endereco: 'Rua das Acácias, 214',
  pagamento: 'dinheiro' as const,
  trocoPara: 10000,
  itens: [
    { quantidade: 1, sabores: [calabresa], tamanhoId: grande },
    { quantidade: 1, sabores: [coca] },
  ],
  ...extra,
});

it('só salão inclui o QR e bloqueia balcão, retirada e delivery, inclusive chamadas diretas', async () => {
  const itens = [{ sabores: [coca], quantidade: 1 }];
  await alterarProduto(db, dono, coca, { precos: [{ tamanhoId: null, centavos: 1400, canaisVenda: ['salao'] }] });
  const visivel = async (canal: 'salao' | 'retirada' | 'delivery') =>
    (await cardapioPublico(db, canal, quartaNoite)).catalogo.categorias.some(c => c.produtos.some(p => p.id === coca));
  expect(await visivel('salao')).toBe(true);
  expect(await visivel('delivery')).toBe(false);
  expect(await visivel('retirada')).toBe(false);
  const erro = { code: 'canal_indisponivel' };
  await expect(criarPedidoDoCardapio(db, pedido({ itens }), quartaNoite)).rejects.toMatchObject(erro);
  await expect(criarPedido(db, camila, { canal: 'balcao', itens }, quartaNoite)).rejects.toMatchObject(erro);
  await expect(criarPedido(db, camila, { canal: 'salao', mesa: 7, itens }, quartaNoite)).resolves.toMatchObject({ total: 1400 });
  await alterarProduto(db, dono, coca, { precos: [{ tamanhoId: null, centavos: 1400, canaisVenda: ['cardapio'] }] });
  expect(await visivel('delivery')).toBe(true);
  expect(await visivel('salao')).toBe(false);
  await expect(criarPedido(db, camila, { canal: 'balcao', itens }, quartaNoite)).rejects.toMatchObject(erro);
});

it('feijoada de quarta e sábado fica bloqueada para todos os canais nos outros dias', async () => {
  const categoriaId = (await criarCategoria(db, dono, { nome: 'Refeições' })).id;
  const { id } = await criarProduto(db, dono, {
    categoriaId, nome: 'Feijoada', tipo: 'item', turnos: ['almoco'], diasVenda: [6, 3],
    precos: [{ tamanhoId: null, centavos: 2500 }],
  });
  await definirHorarios(db, dono, { ...H, dias: { '1': ['almoco'], '3': ['almoco'], '6': ['almoco'] } });
  const segunda = new Date('2026-11-30T15:00:00Z');
  const quarta = new Date('2026-12-02T15:00:00Z');
  const sabado = new Date('2026-12-05T15:00:00Z');
  const itens = [{ quantidade: 1, sabores: [id] }];
  const visivel = async (instante: Date) => (await cardapioPublico(db, 'retirada', instante)).catalogo.categorias.some(c => c.produtos.some(p => p.id === id));
  expect(await visivel(segunda)).toBe(false);
  expect(await visivel(quarta)).toBe(true);
  expect(await visivel(sabado)).toBe(true);
  const bloqueado = { code: 'fora_do_dia' };
  await expect(criarPedidoDoCardapio(db, pedido({ itens }), segunda)).rejects.toMatchObject(bloqueado);
  const codigo = (await codigosDasMesas(db, dono))[0]!.codigo;
  await expect(pedirPelaMesa(db, codigo, { chave: chave(), itens }, segunda)).rejects.toMatchObject(bloqueado);
  await expect(criarPedido(db, camila, { canal: 'balcao', itens }, segunda)).rejects.toMatchObject(bloqueado);
  await expect(criarPedido(db, camila, { canal: 'salao', mesa: 7, itens }, segunda)).rejects.toMatchObject(bloqueado);
  await expect(criarPedido(db, camila, { canal: 'balcao', itens }, quarta)).resolves.toMatchObject({ total: 2500 });
  const admin = await montarCatalogo(db, { canal: 'salao', instante: segunda });
  expect(admin.categorias.flatMap(c => c.produtos).find(p => p.id === id)).toMatchObject({ disponivel: true, foraDoDia: true, diasVenda: [3, 6] });
  await alterarProduto(db, dono, id, { diasVenda: [1] });
  expect(await visivel(segunda)).toBe(true);
  expect(await visivel(quarta)).toBe(false);
  await expect(alterarProduto(db, dono, id, { diasVenda: [] })).rejects.toThrow();
});

describe('pedido do cardápio (C-05, C-Q10, FIN-035)', () => {
  it('fora do horário é recusado sem consumir número; dentro, entra aguardando com o pagamento como intenção', async () => {
    await expect(criarPedidoDoCardapio(db, pedido(), quartaTarde)).rejects.toMatchObject({ code: 'fechado' });
    const r = await criarPedidoDoCardapio(db, pedido(), quartaNoite);
    expect(r).toMatchObject({ numero: 1001, etapa: 'aguardando', total: 6490 + 1400 + 800 });
    const p = await db.selectFrom('pedido').selectAll().where('numero', '=', 1001).executeTakeFirstOrThrow();
    expect(p).toMatchObject({ origem: 'cardapio', canal: 'delivery', pagamento_intencao: 'Dinheiro na entrega, troco para 100,00', taxa_entrega_manual: true, cliente_telefone: '35998124470' });
  });

  it('item indisponível recusa sem número; o mesmo envio repetido não cria outro pedido', async () => {
    await definirDisponivel(db, dono, coca, false);
    await expect(criarPedidoDoCardapio(db, pedido(), quartaNoite)).rejects.toMatchObject({ code: 'indisponivel' });
    await definirDisponivel(db, dono, coca, true);
    const k = chave();
    const a = await criarPedidoDoCardapio(db, pedido({ chave: k }), quartaNoite);
    const b = await criarPedidoDoCardapio(db, pedido({ chave: k }), quartaNoite);
    expect([a.numero, b.numero]).toEqual([1001, 1001]);
  });

  it('o cliente acompanha pela chave; a equipe confirma e a etapa muda', async () => {
    const k = chave();
    await criarPedidoDoCardapio(db, pedido({ chave: k, modo: 'retirada', endereco: null }), quartaNoite);
    const p = await db.selectFrom('pedido').select('id').where('chave_publica', '=', k).executeTakeFirstOrThrow();
    await mudarEtapa(db, camila, p.id, 'preparo');
    expect(await acompanhar(db, k)).toMatchObject({ etapa: 'preparo', situacao: 'Em preparo', modo: 'retirada', total: 7890 });
    await expect(acompanhar(db, 'chave-que-nao-existe-123')).rejects.toMatchObject({ code: 'nao_encontrado' });
  });

  it('com confirmação automática, entra direto em preparo', async () => {
    await db.updateTable('parametro').set({ valor: 'true' }).where('chave', '=', 'cardapio_confirmacao_automatica').execute();
    expect((await criarPedidoDoCardapio(db, pedido(), quartaNoite)).etapa).toBe('preparo');
  });

  it('cria o cliente pelo telefone e liga os pedidos seguintes ao mesmo cadastro (FIN-032)', async () => {
    await criarPedidoDoCardapio(db, pedido(), quartaNoite);
    await criarPedido(db, camila, { canal: 'balcao', clienteNome: 'Luciana', clienteTelefone: '35998124470', itens: [{ quantidade: 1, sabores: [coca] }] });
    const [c] = await listarClientes(db, camila, 'Luciana');
    expect(c).toMatchObject({ nome: 'Luciana', telefone: '35998124470', pedidos: 2, enderecos: [{ rotulo: 'Do cardápio', endereco: 'Rua das Acácias, 214' }] });
  });

  it('o cardápio público mostra o catálogo do canal e se está aberto', async () => {
    const c = await cardapioPublico(db, 'delivery', quartaNoite);
    expect(c.horario.aberto).toBe(true);
    expect(c.taxaEntrega).toBe(800);
    expect(JSON.stringify(c.catalogo)).toContain('Calabresa');
  });
});

describe('o mesmo cliente em qualquer canal (CLI-006)', () => {
  it('o telefone fica sempre no mesmo formato: sem +55, sem o 0 e com o 9 do celular antigo', () => {
    expect(normalizarTelefone('+55 (35) 99812-4470')).toBe('35998124470');
    expect(normalizarTelefone('035 99812-4470')).toBe('35998124470');
    expect(normalizarTelefone('(35) 9812-4470')).toBe('35998124470');
    // Fixo fica como está; o DDD 55 (Santa Maria) não é confundido com o +55.
    expect(normalizarTelefone('(35) 3221-4080')).toBe('3532214080');
    expect(normalizarTelefone('(55) 99123-4567')).toBe('55991234567');
  });

  it('cadastrado no balcão, é achado pelo cardápio de qualquer jeito que digitar; o nome da ficha não muda', async () => {
    const { id } = await cadastrarCliente(db, camila, { nome: 'Luciana Souza', telefone: '(35) 9812-4470' });
    for (const telefone of ['+55 35 99812-4470', '(35) 99812-4470']) {
      const a = await criarPedidoDoCardapio(db, pedido({ telefone, nome: 'Lu' }), quartaNoite);
      const p = await db.selectFrom('pedido').select(['cliente_id', 'cliente_nome']).where('numero', '=', a.numero).executeTakeFirstOrThrow();
      expect(p).toEqual({ cliente_id: id, cliente_nome: 'Lu' });
    }
    expect(await listarClientes(db, camila, 'Luciana')).toMatchObject([{ nome: 'Luciana Souza', telefone: '35998124470', pedidos: 2 }]);
    // Outro cadastro com o mesmo número escrito diferente avisa que já existe.
    await expect(cadastrarCliente(db, camila, { nome: 'Outra', telefone: '035 99812-4470' })).rejects.toMatchObject({ code: 'telefone_repetido' });
  });

  it('endereço novo do cardápio entra na ficha de quem já é cliente quando a entrega é concluída, sem repetir', async () => {
    const { id } = await cadastrarCliente(db, camila, { nome: 'Luciana Souza', telefone: '(35) 99812-4470' });
    const enderecos = async () => (await listarClientes(db, camila, 'Luciana'))[0]?.enderecos.map((e) => [e.rotulo, e.endereco]);
    const marcos = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Marcos', cargo: 'Entregador', perfil: 'entregador' })).pessoa.id);
    const entregar = async (endereco: string, antes: string[][]) => {
      const a = await criarPedidoDoCardapio(db, pedido({ endereco }), quartaNoite);
      const { id: pedidoId } = await db.selectFrom('pedido').select('id').where('numero', '=', a.numero).executeTakeFirstOrThrow();
      await mudarEtapa(db, camila, pedidoId, 'preparo');
      await mudarEtapa(db, camila, pedidoId, 'pronto');
      await mudarEtapa(db, camila, pedidoId, 'entrega', { entregadorId: marcos.id });
      // Até a entrega ser concluída, a ficha não muda.
      expect(await enderecos()).toEqual(antes);
      await mudarEtapa(db, camila, pedidoId, 'concluido');
    };
    expect(id).toBeTruthy();
    await entregar('Rua Nova, 10', []);
    expect(await enderecos()).toEqual([['Do cardápio', 'Rua Nova, 10']]);
    await entregar('rua nova, 10 ', [['Do cardápio', 'Rua Nova, 10']]);
    expect(await enderecos()).toEqual([['Do cardápio', 'Rua Nova, 10']]);
  });
});

describe('mais pedidos (CAR-004)', () => {
  it('últimos 30 dias, todos os canais; meio a meio conta metade; esperando confirmação e indisponível não entram', async () => {
    const pizzas = (await db.selectFrom('categoria').select('id').where('nome', '=', 'Pizzas').executeTakeFirstOrThrow()).id;
    const portuguesa = (await criarProduto(db, dono, { categoriaId: pizzas, nome: 'Portuguesa', tipo: 'pizza', precos: [{ tamanhoId: grande, centavos: 7290 }] })).id;
    await criarPedido(db, camila, { canal: 'balcao', itens: [{ quantidade: 3, sabores: [coca] }] }, quartaNoite);
    await criarPedido(db, camila, { canal: 'salao', mesa: 2, itens: [{ quantidade: 2, sabores: [calabresa], tamanhoId: grande }] }, quartaNoite);
    // Meio a meio: 1,5 calabresa no total contra 0,5 portuguesa (a mais) e 0,5 de calabresa.
    await criarPedido(db, camila, { canal: 'balcao', itens: [{ quantidade: 1, sabores: [portuguesa, calabresa], tamanhoId: grande }] }, quartaNoite);
    // Esperando a confirmação da equipe: não conta.
    await criarPedidoDoCardapio(db, { ...pedido(), itens: [{ quantidade: 10, sabores: [portuguesa], tamanhoId: grande }] }, quartaNoite);
    // Mais de 30 dias antes: fora.
    await criarPedido(db, camila, { canal: 'balcao', itens: [{ quantidade: 9, sabores: [portuguesa], tamanhoId: grande }] }, new Date('2026-10-20T23:00:00Z'));

    const depois = new Date(quartaNoite.getTime() + 60 * 60 * 1000);
    expect(await maisPedidos(db, depois)).toEqual([coca, calabresa, portuguesa]);
    await definirDisponivel(db, dono, coca, false);
    expect((await cardapioPublico(db, 'delivery', depois)).maisPedidos).toEqual([calabresa, portuguesa]);
  });
});

describe('clientes e crédito do fiado (FIN-032, C-Q06, C-Q15)', () => {
  it('telefone repetido só avisa; restrição completa só para quem tem a permissão', async () => {
    await cadastrarCliente(db, dono, { nome: 'Seu Antônio', telefone: '35 3221-0000', restricao: 'Deu cheque sem fundo em 2025', restricaoCurta: 'Só à vista' });
    await expect(cadastrarCliente(db, camila, { nome: 'Antônio filho', telefone: '3532210000' })).rejects.toMatchObject({ code: 'telefone_repetido' });
    await cadastrarCliente(db, camila, { nome: 'Antônio filho', telefone: '3532210000', confirmarTelefone: true });
    await expect(cadastrarCliente(db, camila, { nome: 'X', restricao: 'y' })).rejects.toMatchObject({ code: 'sem_permissao' });
    const [deCamila] = await listarClientes(db, camila, 'Seu Antônio');
    expect(deCamila).toMatchObject({ restricao: null, restricaoCurta: 'Só à vista' });
    const [doDono] = await listarClientes(db, dono, 'Seu Antônio');
    expect(doDono!.restricao).toBe('Deu cheque sem fundo em 2025');
  });

  it('fiado acima do limite ou com restrição pede exceção com motivo; o limite não muda', async () => {
    const { id } = await cadastrarCliente(db, dono, { nome: 'Dona Cida', telefone: '35999990000' });
    await definirCredito(db, dono, id, { limite: 3000, restricaoCredito: false });
    const a = await criarPedido(db, camila, { canal: 'balcao', clienteNome: 'Dona Cida', itens: [{ quantidade: 3, sabores: [coca] }] });
    await expect(converterEmFiado(db, dono, { tipo: 'pedido', id: a.id }, { clienteId: id })).rejects.toMatchObject({ code: 'credito_bloqueado' });
    await converterEmFiado(db, dono, { tipo: 'pedido', id: a.id }, { clienteId: id, excecao: 'cliente antiga, pagou tudo em novembro' });
    const [c] = await listarClientes(db, dono, 'Cida');
    expect(c).toMatchObject({ limiteCredito: 3000, fiadoEmAberto: 4200 });
    await definirCredito(db, dono, id, { limite: null, restricaoCredito: true });
    const b = await criarPedido(db, camila, { canal: 'balcao', clienteNome: 'Dona Cida', itens: [{ quantidade: 1, sabores: [coca] }] });
    await expect(converterEmFiado(db, dono, { tipo: 'pedido', id: b.id }, { clienteId: id })).rejects.toThrow(/restrição de crédito/);
    await expect(definirCredito(db, camila, id, { limite: 1, restricaoCredito: false })).rejects.toMatchObject({ code: 'sem_permissao' });
  });
});

describe('cidades atendidas no cardápio (CLI-004)', () => {
  it('endereço de outra cidade não é aceito; sem cidade configurada, não há controle', async () => {
    const { definirRegraDeEntrega } = await import('../src/integracoes/rota.ts');
    await expect(criarPedidoDoCardapio(db, pedido({ cidade: 'Piranguinho' }), quartaNoite)).resolves.toBeTruthy();
    await definirRegraDeEntrega(db, dono, { faixas: [{ ateKm: 8, taxaCentavos: 800 }], origem: '', cidades: ['Itajubá'] });
    await expect(criarPedidoDoCardapio(db, pedido({ cidade: 'Piranguinho' }), quartaNoite)).rejects.toMatchObject({ code: 'fora_da_cidade' });
    await expect(criarPedidoDoCardapio(db, pedido({ cidade: 'ITAJUBA' }), quartaNoite)).resolves.toBeTruthy();
  });
});

describe('endereços com nome (CLI-005)', () => {
  it('a equipe edita e apaga o endereço salvo; o pedido de cliente novo guarda o nome escolhido', async () => {
    const { id } = await cadastrarCliente(db, dono, { nome: 'Dona Rita', telefone: '35999992222' });
    await adicionarEndereco(db, camila, id, { rotulo: 'Casa', endereco: 'Rua A, 1 - Centro', preferido: true });
    await adicionarEndereco(db, camila, id, { rotulo: 'Trabalho', endereco: 'Rua B, 2 - Centro' });
    const [antes] = await listarClientes(db, camila, 'Rita');
    const trabalho = antes?.enderecos.find((e) => e.rotulo === 'Trabalho');
    await alterarEnderecoDoCliente(db, camila, id, trabalho?.id ?? '', { rotulo: 'Loja', endereco: 'Rua B, 20 - Centro', preferido: true });
    await removerEnderecoDoCliente(db, camila, id, antes?.enderecos.find((e) => e.rotulo === 'Casa')?.id ?? '');
    const [depois] = await listarClientes(db, camila, 'Rita');
    expect(depois?.enderecos).toEqual([{ id: trabalho?.id, rotulo: 'Loja', endereco: 'Rua B, 20 - Centro', preferido: true }]);

    await criarPedido(db, camila, { canal: 'delivery', pagamentoCombinado: 'Pix na entrega', clienteNome: 'Seu Zé', clienteTelefone: '35999993333', endereco: 'Rua C, 3 - Centro', enderecoRotulo: 'Trabalho', taxaEntregaCentavos: 800, itens: [{ quantidade: 1, sabores: [coca] }] });
    expect((await listarClientes(db, camila, 'Seu Zé'))[0]?.enderecos[0]).toMatchObject({ rotulo: 'Trabalho', endereco: 'Rua C, 3 - Centro' });
  });
});

describe('cliente bloqueado (CLI-003)', () => {
  it('só proprietário bloqueia, com motivo; o cardápio recusa sem dizer por quê; a equipe só envia com liberação do dono', async () => {
    const { id } = await cadastrarCliente(db, dono, { nome: 'Seu Jorge', telefone: '35999991111' });
    await expect(bloquearCliente(db, camila, id, 'Ofendeu a entregadora')).rejects.toMatchObject({ code: 'sem_permissao' });
    await expect(bloquearCliente(db, dono, id, ' ')).rejects.toThrow(/motivo/);
    await bloquearCliente(db, dono, id, 'Ofendeu a entregadora');
    expect((await listarClientes(db, camila, 'Jorge'))[0]?.bloqueio).toMatchObject({ motivo: 'Ofendeu a entregadora' });

    const antes = (await db.selectFrom('contador').select('valor').where('nome', '=', 'pedido').executeTakeFirstOrThrow()).valor;
    await expect(criarPedidoDoCardapio(db, pedido({ telefone: '(35) 99999-1111' }), quartaNoite)).rejects.toMatchObject({
      code: 'pedido_nao_recebido',
      message: 'Não conseguimos receber seu pedido pelo cardápio. Ligue para o restaurante.',
    });
    const novo = { canal: 'balcao' as const, clienteNome: 'Seu Jorge', clienteTelefone: '35999991111', itens: [{ quantidade: 1, sabores: [coca] }] };
    await expect(criarPedido(db, camila, novo)).rejects.toMatchObject({ code: 'cliente_bloqueado' });
    await expect(criarPedido(db, camila, { ...novo, liberarBloqueio: { motivo: 'pediu desculpas' } })).rejects.toMatchObject({ code: 'sem_permissao' });
    // Nada disso tirou número (C-Q10).
    expect((await db.selectFrom('contador').select('valor').where('nome', '=', 'pedido').executeTakeFirstOrThrow()).valor).toBe(antes);
    const liberado = await criarPedido(db, dono, { ...novo, liberarBloqueio: { motivo: 'pediu desculpas' } });
    expect(liberado.eventos.map((e) => e.evento)).toContain('Cliente bloqueado; pedido liberado: pediu desculpas');
    // Fiado novo, nem com exceção.
    await expect(converterEmFiado(db, dono, { tipo: 'pedido', id: liberado.id }, { clienteId: id, excecao: 'qualquer' })).rejects.toMatchObject({ code: 'cliente_bloqueado' });

    await bloquearCliente(db, dono, id, null);
    expect((await listarClientes(db, camila, 'Jorge'))[0]?.bloqueio).toBeNull();
    await expect(criarPedido(db, camila, novo)).resolves.toBeTruthy();
  });
});

describe('clientes em páginas', () => {
  it('devolve 50 por vez e diz se há mais; a busca vai ao banco', async () => {
    const { paginaDeClientes } = await import('../src/clientes/clientes.ts');
    for (let i = 0; i < 55; i++) await cadastrarCliente(db, dono, { nome: `Cliente ${String(i).padStart(2, '0')}`, telefone: `3599${String(1000000 + i)}` });
    const p1 = await paginaDeClientes(db, dono, undefined, 0, 50);
    expect(p1.clientes).toHaveLength(50);
    expect(p1.temMais).toBe(true);
    const p2 = await paginaDeClientes(db, dono, undefined, 50, 50);
    expect(p2.temMais).toBe(false);
    expect(new Set([...p1.clientes, ...p2.clientes].map((c) => c.id)).size).toBe(p1.clientes.length + p2.clientes.length);
    expect((await paginaDeClientes(db, dono, 'cliente 54', 0, 50)).clientes.map((c) => c.nome)).toEqual(['Cliente 54']);
  });
});

describe('cliente no atendimento (CLI-001, CLI-002)', () => {
  it('delivery com telefone novo cadastra o cliente; endereço novo fica salvo; a busca pelo telefone acha', async () => {
    const { clienteDoTelefone } = await import('../src/clientes/clientes.ts');
    const pedido = (endereco: string) =>
      criarPedido(db, camila, { canal: 'delivery', pagamentoCombinado: 'Pix na entrega', clienteNome: 'Luciana', clienteTelefone: '(35) 99812-4470', endereco, taxaEntregaCentavos: 800, itens: [{ quantidade: 1, sabores: [coca] }] });
    await pedido('Rua das Acácias, 214');
    await pedido('rua das acácias, 214 ');
    await pedido('Rua Nova, 10');
    const c = await clienteDoTelefone(db, camila, '35998124470');
    expect(c).toMatchObject({ nome: 'Luciana' });
    expect(c?.enderecos.map((e) => e.endereco)).toEqual(['Rua das Acácias, 214', 'Rua Nova, 10']);
    expect(await clienteDoTelefone(db, camila, '35900000000')).toBeNull();
  });

  it('editar cliente; CPF e restrição só com a permissão de restrições', async () => {
    const { alterarCliente } = await import('../src/clientes/clientes.ts');
    const { id } = await cadastrarCliente(db, dono, { nome: 'Seu Zé', telefone: '35 99999-1111' });
    await alterarCliente(db, camila, id, { nome: 'Seu José' });
    await expect(alterarCliente(db, camila, id, { restricao: 'Não aceitar fiado' })).rejects.toMatchObject({ code: 'sem_permissao' });
    await alterarCliente(db, dono, id, { restricao: 'Não aceitar fiado', cpf: '529.982.247-25' });
    expect((await listarClientes(db, dono, 'José'))[0]).toMatchObject({ nome: 'Seu José', restricao: 'Não aceitar fiado' });
  });

  it('gerente (vê restrições) muda o crédito e deixa no fiado; atendente não', async () => {
    const gerente = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Lia', cargo: 'Gerente', perfil: 'gerente' })).pessoa.id);
    const { id } = await cadastrarCliente(db, dono, { nome: 'Dona Rosa' });
    await definirCredito(db, gerente, id, { limite: 10000, restricaoCredito: false });
    const p = await criarPedido(db, camila, { canal: 'balcao', itens: [{ quantidade: 1, sabores: [coca] }] });
    await expect(converterEmFiado(db, camila, { tipo: 'pedido', id: p.id }, { clienteId: id })).rejects.toMatchObject({ code: 'sem_permissao' });
    await converterEmFiado(db, gerente, { tipo: 'pedido', id: p.id }, { clienteId: id });
    expect((await listarClientes(db, dono, 'Rosa'))[0]).toMatchObject({ fiadoEmAberto: 1400 });
  });
});

describe('horário por produto e datas especiais (C-Q16.1)', () => {
  it('CAR-005: à noite, o produto só do almoço vem no fim, marcado, e o pedido é recusado sem gastar número', async () => {
    const refeicoes = await criarCategoria(db, dono, { nome: 'Refeições', ordem: -1 });
    const pf = (await criarProduto(db, dono, { categoriaId: refeicoes.id, nome: 'Prato feito', tipo: 'item', turnos: ['almoco'], precos: [{ tamanhoId: null, centavos: 2500 }] })).id;
    const { catalogo } = await cardapioPublico(db, 'retirada', quartaNoite);
    // Cadastrada antes, mas sem nada para pedir à noite: vai para depois das pizzas.
    expect(catalogo.categorias.map((c) => c.nome)).toEqual(['Pizzas', 'Refeições']);
    const prato = catalogo.categorias[1]!.produtos.find((p) => p.id === pf);
    expect(prato).toMatchObject({ foraDoTurno: 'Só no almoço, a partir das 11h' });
    expect(catalogo.categorias[0]!.produtos.every((p) => !('foraDoTurno' in p))).toBe(true);
    // No almoço (quarta 12h), as refeições vêm primeiro e a pizza da noite vem marcada.
    await db.updateTable('produto').set({ turnos: ['noite'] }).where('id', '=', calabresa).execute();
    const almoco = (await cardapioPublico(db, 'retirada', new Date('2026-12-02T15:00:00Z'))).catalogo;
    expect(almoco.categorias.map((c) => c.nome)).toEqual(['Refeições', 'Pizzas']);
    expect(almoco.categorias[1]!.produtos.find((p) => p.id === calabresa)).toMatchObject({ foraDoTurno: 'Só à noite, a partir das 18h' });
    const antes = (await db.selectFrom('contador').select('valor').where('nome', '=', 'pedido').executeTakeFirstOrThrow()).valor;
    await expect(criarPedidoDoCardapio(db, pedido({ modo: 'retirada', endereco: null, itens: [{ quantidade: 1, sabores: [pf] }] }), quartaNoite)).rejects.toMatchObject({ code: 'fora_do_turno' });
    expect((await db.selectFrom('contador').select('valor').where('nome', '=', 'pedido').executeTakeFirstOrThrow()).valor).toBe(antes);
    // A equipe vende assim mesmo.
    await expect(criarPedido(db, camila, { canal: 'balcao', itens: [{ quantidade: 1, sabores: [pf] }] }, quartaNoite)).resolves.toBeTruthy();
  });

  it('PRM-001: divulgação de quarta vai para o carrossel com link para a categoria e não mexe no preço', async () => {
    const { criarPromocao } = await import('../src/catalogo/catalogo.ts');
    const refeicoes = await criarCategoria(db, dono, { nome: 'Feijoadas' });
    await criarPromocao(db, dono, { nome: 'Quarta da feijoada', tipo: 'divulgacao', valor: 0, inicio: '2026-12-01', diasSemana: [3], canais: ['retirada', 'delivery'], link: { tipo: 'categoria', id: refeicoes.id } });
    await criarPromocao(db, dono, { nome: 'Calabresa mais barata', tipo: 'preco_fixo', valor: 5490, inicio: '2026-12-01', canais: ['delivery'], alvos: [{ produtoId: calabresa }] });
    await expect(criarPromocao(db, dono, { nome: 'Sem desconto', tipo: 'percentual', valor: 0, inicio: '2026-12-01', canais: ['delivery'], alvos: [{ produtoId: calabresa }] })).rejects.toThrow();
    const quarta = await cardapioPublico(db, 'delivery', quartaNoite);
    expect(quarta.promocoes.map((p) => [p.nome, p.tipo, p.link])).toEqual([
      ['Quarta da feijoada', 'divulgacao', { tipo: 'categoria', id: refeicoes.id }],
      ['Calabresa mais barata', 'preco_fixo', { tipo: 'produto', id: calabresa }],
    ]);
    const variacao = quarta.catalogo.categorias.flatMap((c) => c.produtos).find((p) => p.id === calabresa)!.variacoes[0]!;
    expect(variacao).toMatchObject({ base: 6490, preco: 5490, promocao: { nome: 'Calabresa mais barata' } });
    // Quinta: a divulgação de quarta não aparece.
    const quinta = await cardapioPublico(db, 'delivery', new Date('2026-12-03T23:00:00Z'));
    expect(quinta.promocoes.map((p) => p.nome)).toEqual(['Calabresa mais barata']);
  });

  it('avisa as datas especiais dos próximos 7 dias', async () => {
    const r = await cardapioPublico(db, 'retirada', new Date('2026-12-20T15:00:00Z'));
    expect(r.proximasDatas).toEqual([{ data: '2026-12-25', motivo: 'Natal', turnos: [] }]);
    expect((await cardapioPublico(db, 'retirada', quartaNoite)).proximasDatas).toEqual([]);
  });
});
