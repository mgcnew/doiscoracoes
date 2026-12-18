import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { definirHorarios } from '../src/cardapio/cardapio.ts';
import { criarCategoria, criarProduto } from '../src/catalogo/catalogo.ts';
import { createDb } from '../src/db/index.ts';
import { criarContaPagar } from '../src/financeiro/financeiro.ts';
import { fecharComanda, receberPagamento, removerServico } from '../src/pagamentos/pagamentos.ts';
import { cancelarItem, cancelarPedido, criarPedido, mudarEtapa } from '../src/pedidos/pedidos.ts';
import { janela, painel, relatorioCaixa, relatorioServico, relatorioVendas } from '../src/relatorios/relatorios.ts';
import { abrirCaixa, caixaDoRelatorio, fecharCaixa, registrarMovimento } from '../src/caixa/caixa.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';
import { ocultarAvisos } from '../src/relatorios/avisosOcultos.ts';
import { entregasDetalhadas, vendasDetalhadas } from '../src/relatorios/detalhes.ts';
import { concluirEntrega, trocarEntregador, voltouSemEntregar } from '../src/entregas/entregas.ts';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());

let dono: Ator;
let camila: Ator;
let gerente: Ator;
let rafael: Ator;
let prato: string;
let n = 0;
const chave = () => `rel-${++n}-${Date.now()}`;
// Quarta, 02/12/2026, em São Paulo.
const as = (hhmm: string, dia = '2026-12-02') => new Date(`${dia}T${hhmm}:00-03:00`);

beforeEach(async () => {
  await limparBanco(db);
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  camila = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' })).pessoa.id);
  gerente = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Joana', cargo: 'Gerente', perfil: 'gerente', permissoes: ['ped_criar', 'cx_proprio'] })).pessoa.id);
  rafael = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Rafael', cargo: 'Caixa', perfil: 'caixa' })).pessoa.id);
  const cat = await criarCategoria(db, dono, { nome: 'Pratos' });
  prato = (await criarProduto(db, dono, { categoriaId: cat.id, nome: 'Prato do dia', tipo: 'item', precos: [{ tamanhoId: null, centavos: 3000 }] })).id;
  await definirHorarios(db, dono, {
    turnos: [
      { id: 'almoco', nome: 'Almoço', inicio: '11:00', fim: '15:00' },
      { id: 'noite', nome: 'Noite', inicio: '18:00', fim: '23:30' },
    ],
    dias: { '3': ['almoco', 'noite'] },
    especiais: [],
  });
});

/** Balcão pago no Pix e concluído na hora dada (PED-003: só sai como retirado quitado). */
async function balcao(criado: string, concluido: string, dia = '2026-12-02', quantidade = 1) {
  const p = await criarPedido(db, camila, { canal: 'balcao', itens: [{ quantidade, sabores: [prato] }] }, as(criado, dia), null);
  await mudarEtapa(db, camila, p.id, 'pronto', {}, as(concluido, dia));
  await receberPagamento(db, camila, { tipo: 'pedido', id: p.id }, { chave: chave(), meio: 'pix', valor: quantidade * 3000 }, as(concluido, dia));
  return mudarEtapa(db, camila, p.id, 'concluido', {}, as(concluido, dia));
}

describe('faturamento (FIN-058, REL-001, REL-002)', () => {
  it('avulso conta na conclusão; mesa só quando a conta fecha; almoço e noite pela hora do pedido', async () => {
    await balcao('12:00', '12:30');
    // Mesa pedida às 13h e fechada às 15h20: dia 02, turno do almoço.
    const m = await criarPedido(db, camila, { canal: 'salao', mesa: 4, itens: [{ quantidade: 2, sabores: [prato] }] }, as('13:00'), null);
    await mudarEtapa(db, camila, m.id, 'pronto', {}, as('13:30'));
    const sem = await relatorioVendas(db, dono, { de: '2026-12-02', ate: '2026-12-02', agrupar: 'dia' });
    expect(sem).toMatchObject({ faturamento: 3000, pedidos: 1 });
    await receberPagamento(db, camila, { tipo: 'comanda', id: m.comandaId! }, { chave: chave(), meio: 'pix', valor: 6600 }, as('15:15'));
    await fecharComanda(db, camila, m.comandaId!, as('15:20'));
    await balcao('19:00', '19:40');
    const r = await relatorioVendas(db, dono, { de: '2026-12-02', ate: '2026-12-02', agrupar: 'dia' });
    expect(r).toMatchObject({ faturamento: 3000 + 6000 + 3000, pedidos: 3, turnos: { almoco: { valor: 9000, pedidos: 2 }, noite: { valor: 3000 }, fora: { valor: 0 } }, canais: { mesa: 6000, balcao: 6000 } });
    // Serviço não é faturamento (FIN-058): a mesa pagou 66,00 mas conta 60,00; os dois balcões, 30,00 cada.
    expect(r.recebimentos).toEqual([{ meio: 'Pix', valor: 6600 + 3000 + 3000 }]);
    expect(r.maisVendidos[0]).toMatchObject({ descricao: 'Prato do dia', quantidade: 4, total: 12000 });
  });

  it('cancelar depois da conclusão não muda o dia original e reduz no dia do cancelamento', async () => {
    const p = await balcao('20:00', '20:30', '2026-12-02', 2);
    // Dia seguinte: cancela 1 unidade e depois o pedido inteiro.
    await cancelarItem(db, dono, p.id, p.itens[0]!.id, 1, 'reclamação');
    await cancelarPedido(db, dono, p.id, 'devolvido');
    const dia2 = await relatorioVendas(db, dono, { de: '2026-12-02', ate: '2026-12-02', agrupar: 'dia' });
    expect(dia2.faturamento).toBe(6000);
    // O dia do relatório é o de São Paulo; à noite, a data em UTC já é a de amanhã.
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const depois = await relatorioVendas(db, dono, { de: hoje, ate: hoje, agrupar: 'dia' });
    expect(depois.faturamento).toBe(-6000);
  });

  it('pedido do turno fora dos horários aparece como fora do horário; período anterior do mesmo tamanho', async () => {
    await balcao('16:10', '16:20');
    await balcao('12:00', '12:10', '2026-12-01');
    const r = await relatorioVendas(db, dono, { de: '2026-12-02', ate: '2026-12-02', agrupar: 'dia' });
    expect(r).toMatchObject({ turnos: { fora: { valor: 3000, pedidos: 1 } }, anterior: 3000 });
  });
});

describe('vendas detalhadas (REL-007)', () => {
  it('cada venda com itens e pagamento; a mesa é uma conta só; cancelados à parte; o vendido de cada produto', async () => {
    await balcao('12:00', '12:30');
    const m1 = await criarPedido(db, camila, { canal: 'salao', mesa: 4, itens: [{ quantidade: 2, sabores: [prato] }] }, as('13:00'), null);
    const m2 = await criarPedido(db, camila, { canal: 'salao', mesa: 4, itens: [{ quantidade: 1, sabores: [prato] }] }, as('13:10'), null);
    await mudarEtapa(db, camila, m1.id, 'pronto', {}, as('13:30'));
    await mudarEtapa(db, camila, m2.id, 'pronto', {}, as('13:30'));
    await receberPagamento(db, camila, { tipo: 'comanda', id: m1.comandaId! }, { chave: chave(), meio: 'credito', valor: 5000 }, as('14:00'));
    await receberPagamento(db, camila, { tipo: 'comanda', id: m1.comandaId! }, { chave: chave(), meio: 'pix', valor: 4900 }, as('14:00'));
    await fecharComanda(db, camila, m1.comandaId!, as('14:05'));
    const cancelado = await criarPedido(db, camila, { canal: 'balcao', clienteNome: 'Jorge', itens: [{ quantidade: 1, sabores: [prato] }] }, as('19:00'), null);
    await cancelarPedido(db, dono, cancelado.id, 'cliente desistiu');

    await expect(vendasDetalhadas(db, camila, { de: '2026-12-02', ate: '2026-12-02' })).rejects.toMatchObject({ code: 'sem_permissao' });
    const r = await vendasDetalhadas(db, dono, { de: '2026-12-02', ate: '2026-12-02' });
    expect(r.vendas).toHaveLength(2);
    // A mais nova primeiro: a mesa 4, com os dois pedidos, e o serviço só no pagamento.
    expect(r.vendas[0]).toMatchObject({ canal: 'salao', mesa: 4, numeros: [m1.numero, m2.numero].sort((a, b) => a - b), turno: 'almoco', valor: 9000, atendente: 'Camila' });
    expect(r.vendas[0]?.itens).toEqual([
      { descricao: 'Prato do dia', quantidade: 2, total: 6000 },
      { descricao: 'Prato do dia', quantidade: 1, total: 3000 },
    ]);
    expect(r.vendas[0]?.pagamentos).toEqual(expect.arrayContaining([{ meio: 'Cartão de crédito', valor: 5000 }, { meio: 'Pix', valor: 4900 }]));
    expect(r.vendas[1]).toMatchObject({ canal: 'balcao', valor: 3000, pagamentos: [{ meio: 'Pix', valor: 3000 }] });
    expect(r.cancelados).toEqual([expect.objectContaining({ numero: cancelado.numero, etapa: 'cancelado', cliente: 'Jorge', motivo: 'cliente desistiu', valor: 3000 })]);
    expect(r.produtos).toEqual([{ produto: 'Prato do dia', categoria: 'Pratos', quantidade: 4, total: 12000 }]);
  });
});

describe('painel (REL-004, REL-006)', () => {
  it('sem "Ver financeiro" só vem o operacional; com a permissão vêm vendas, contas e saldo', async () => {
    await criarPedido(db, camila, { canal: 'balcao', itens: [{ quantidade: 1, sabores: [prato] }] }, new Date(), null);
    const op = await painel(db, gerente, 'hoje');
    expect(op.financeiro).toBeNull();
    expect(op.agora.pedidos.total).toBe(1);
    expect(op.emAndamento[0]!.valor).toBeNull();
    await criarContaPagar(db, dono, { fornecedor: 'Gás Fácil', categoria: 'Gás e energia', valor: 64000, vencimento: '2026-11-20' }, new Date('2026-12-02T15:00:00Z'));
    const fin = await painel(db, dono, 'hoje');
    expect(fin.financeiro).not.toBeNull();
    // FIN-017: a vencida entra no total a pagar.
    expect(fin.financeiro!.contas.total).toBeGreaterThanOrEqual(64000);
    expect(fin.financeiro!.contas.vencidas[0]).toMatchObject({ fornecedor: 'Gás Fácil' });
    expect(fin.alertas.some((a) => a.tipo === 'contas')).toBe(true);
    expect(fin.financeiro!.periodo.barras).toHaveLength(14);
  });
});

describe('relatórios de caixa e serviço (REL-005)', () => {
  it('caixa por turno mostra esperado, contado e diferença; serviço mostra o recebido e o disponível', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 10000 }, as('18:00'));
    const m = await criarPedido(db, camila, { canal: 'salao', mesa: 2, itens: [{ quantidade: 1, sabores: [prato] }] }, as('19:00'), null);
    await receberPagamento(db, rafael, { tipo: 'comanda', id: m.comandaId! }, { chave: chave(), meio: 'dinheiro', valor: 3300 }, as('20:00'));
    await fecharCaixa(db, rafael, { encontrado: 13000, motivo: 'nao' }, as('23:40'));
    const c = await relatorioCaixa(db, dono, { de: '2026-12-02', ate: '2026-12-02' });
    expect(c.turnos[0]).toMatchObject({ operador: 'Rafael', vendasDinheiro: 3300, esperado: 13300, contado: 13000, diferenca: -300, reconhecido: false });
    const s = await relatorioServico(db, dono, { de: '2026-12-02', ate: '2026-12-02' });
    expect(s.servico).toMatchObject({ recebidoNoPeriodo: 300, repassadoNoPeriodo: 0, disponivelHoje: 300 });
    // FIN-063: tirada a taxa, o serviço daquela conta deixa de contar como recebido, como no repasse.
    await removerServico(db, rafael, { tipo: 'comanda', id: m.comandaId! }, 'cliente pediu', as('20:30'));
    const sem = await relatorioServico(db, dono, { de: '2026-12-02', ate: '2026-12-02' });
    expect(sem.servico).toMatchObject({ recebidoNoPeriodo: 0, disponivelHoje: 0 });
    await expect(relatorioCaixa(db, gerente, { de: '2026-12-02', ate: '2026-12-02' })).rejects.toMatchObject({ code: 'sem_permissao' });
  });
});

describe('um caixa aberto no relatório (REL-007 e)', () => {
  it('cada lançamento com a hora e quem fez, a conferência e o recebido fora da gaveta', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 10000 }, as('18:00'));
    const m = await criarPedido(db, camila, { canal: 'salao', mesa: 2, itens: [{ quantidade: 2, sabores: [prato] }] }, as('19:00'), null);
    await receberPagamento(db, rafael, { tipo: 'comanda', id: m.comandaId! }, { chave: chave(), meio: 'dinheiro', valor: 3300 }, as('20:00'));
    await receberPagamento(db, rafael, { tipo: 'comanda', id: m.comandaId! }, { chave: chave(), meio: 'pix', valor: 3300 }, as('20:01'));
    await registrarMovimento(db, rafael, { tipo: 'sangria', valor: 5000, descricao: 'Para o cofre', destino: 'Cofre' }, as('21:00'));
    await fecharCaixa(db, rafael, { encontrado: 8300, motivo: 'sei', justificativa: 'Conferido' }, as('23:40'));
    const { id } = (await relatorioCaixa(db, dono, { de: '2026-12-02', ate: '2026-12-02' })).turnos[0]!;

    await expect(caixaDoRelatorio(db, gerente, id)).rejects.toMatchObject({ code: 'sem_permissao' });
    const c = await caixaDoRelatorio(db, dono, id);
    expect(c.turno).toMatchObject({ abertoPor: { nome: 'Rafael' }, fundoContado: 10000, esperado: 8300, encontrado: 8300, diferenca: 0, fechadoPor: 'Rafael' });
    expect(c.turno.movimentos.map((x) => [x.tipo, x.valor, x.autor])).toEqual([
      ['venda', 3300, 'Rafael'],
      ['sangria', -5000, 'Rafael'],
    ]);
    expect(c.foraDaGaveta.find((f) => f.nome === 'Pix')?.valor).toBe(3300);
  });
});

describe('entregas do período (REL-007 f)', () => {
  it('cada entrega com cliente, endereço, tempo e todos os entregadores que levaram, na ordem', async () => {
    const pessoa = async (nome: string) => carregarAtor(db, (await criarPessoa(db, dono, { nome, cargo: 'Entregador', perfil: 'entregador' })).pessoa.id);
    const marcos = await pessoa('Marcos');
    const juliano = await pessoa('Juliano');
    const diego = await pessoa('Diego');
    const p = await criarPedido(db, camila, { canal: 'delivery', clienteNome: 'Luciana', endereco: 'Rua A, 10', taxaEntregaCentavos: 800, pagamentoCombinado: 'Pix na entrega', itens: [{ quantidade: 1, sabores: [prato] }] }, as('19:00'), null);
    await mudarEtapa(db, camila, p.id, 'pronto', {}, as('19:20'));
    await mudarEtapa(db, camila, p.id, 'entrega', { entregadorId: marcos.id }, as('19:25'));
    await voltouSemEntregar(db, camila, p.id, { motivo: 'cliente não atendeu', pagarAoEntregador: 0 }, as('19:50'));
    await mudarEtapa(db, camila, p.id, 'entrega', { entregadorId: juliano.id }, as('20:00'));
    await trocarEntregador(db, camila, p.id, { entregadorId: diego.id, motivo: 'moto quebrou', pagarAoAnterior: 0 });
    await concluirEntrega(db, rafael, p.id, { pagamento: { chave: chave(), meio: 'pix', destinoPix: 'entregador' } }, as('20:30'));

    await expect(entregasDetalhadas(db, camila, { de: '2026-12-02', ate: '2026-12-02' })).rejects.toMatchObject({ code: 'sem_permissao' });
    const { entregas } = await entregasDetalhadas(db, dono, { de: '2026-12-02', ate: '2026-12-02' });
    expect(entregas).toHaveLength(1);
    expect(entregas[0]).toMatchObject({
      numero: p.numero,
      etapa: 'concluido',
      cliente: 'Luciana',
      endereco: 'Rua A, 10',
      entregador: 'Diego',
      levaram: ['Marcos', 'Juliano', 'Diego'],
      minutos: 30,
      taxa: 800,
      total: 3800,
      pagamento: [{ meio: 'Pix', valor: 3800 }],
    });
    expect(entregas[0]?.historico.map((h) => h.texto)).toEqual([
      'Saiu com Marcos',
      'Voltou da rua sem entregar: cliente não atendeu (Marcos)',
      'Saiu com Juliano',
      'Entrega passou de Juliano para Diego: moto quebrou',
      'Entregue',
    ]);
  });
});

describe('outras datas no Início', () => {
  // Quinta, 03/12/2026, 15h em São Paulo.
  const agora = new Date('2026-12-03T18:00:00Z');

  it('compara com o período anterior do mesmo tamanho', () => {
    const j = janela('outro', agora, { de: '2026-11-10', ate: '2026-11-16' });
    expect(j).toMatchObject({ de: '2026-11-10', ate: '2026-11-17' });
    expect(j.anterior.inicio.toISOString()).toBe('2026-11-03T03:00:00.000Z');
    expect(j.anterior.fim.toISOString()).toBe('2026-11-10T03:00:00.000Z');
  });

  it('terminando hoje, vale até agora; o anterior, até o mesmo ponto', () => {
    const j = janela('outro', agora, { de: '2026-12-02', ate: '2026-12-03' });
    expect(j.fim).toEqual(agora);
    expect(j.anterior.fim.getTime() - j.anterior.inicio.getTime()).toBe(j.fim.getTime() - j.inicio.getTime());
  });

  it('recusa data futura, invertida ou mais de um ano', () => {
    expect(() => janela('outro', agora, { de: '2026-12-01', ate: '2026-12-04' })).toThrow(/hoje/);
    expect(() => janela('outro', agora, { de: '2026-11-10', ate: '2026-11-01' })).toThrow();
    expect(() => janela('outro', agora, { de: '2025-01-01', ate: '2026-12-01' })).toThrow(/um ano/);
  });

  it('o painel devolve barras por dia até 14 dias e por semana depois', async () => {
    const r = await painel(db, dono, 'outro', agora, { de: '2026-11-10', ate: '2026-11-16' });
    expect(r.financeiro?.periodo.barras).toHaveLength(7);
    expect(r.financeiro?.periodo.anterior.rotulo).toBe('período anterior');
    const mes = await painel(db, dono, 'outro', agora, { de: '2026-11-04', ate: '2026-12-03' });
    expect(mes.financeiro?.periodo.barras).toHaveLength(5);
  });
});

describe('limpar e lembrar mais tarde no sino (AVI-002)', () => {
  it('cada aviso diz seus itens; o escondido vale para a pessoa e o adiado expira', async () => {
    const agora = new Date('2026-12-02T15:00:00Z');
    const [conta] = await criarContaPagar(db, dono, { fornecedor: 'Gás Fácil', categoria: 'Gás e energia', valor: 64000, vencimento: '2026-11-20' }, agora);
    if (!conta) throw new Error('sem conta');
    const antes = await painel(db, dono, 'hoje', agora);
    const contas = antes.alertas.find((a) => a.tipo === 'contas');
    expect(contas?.itens).toEqual([conta.id]);
    expect(antes.ocultos).toEqual([]);

    await ocultarAvisos(db, dono, { avisos: [{ tipo: 'contas', itens: contas?.itens ?? [], ate: null }] }, agora);
    expect((await painel(db, dono, 'hoje', agora)).ocultos).toEqual([{ tipo: 'contas', itens: [conta.id], ate: null }]);
    // De cada pessoa: o gerente continua sem nada escondido.
    expect((await painel(db, gerente, 'hoje', agora)).ocultos).toEqual([]);

    // Adiado por 1 hora: vale até a hora, depois some da lista e o aviso volta.
    const umaHora = new Date(agora.getTime() + 3600_000).toISOString();
    await ocultarAvisos(db, dono, { avisos: [{ tipo: 'caixa', itens: ['x'], ate: umaHora }] }, agora);
    expect((await painel(db, dono, 'hoje', agora)).ocultos.map((o) => o.tipo).sort()).toEqual(['caixa', 'contas']);
    expect((await painel(db, dono, 'hoje', new Date(agora.getTime() + 2 * 3600_000))).ocultos.map((o) => o.tipo)).toEqual(['contas']);

    // Mostrar de novo.
    await ocultarAvisos(db, dono, { mostrar: ['contas', 'caixa'] }, agora);
    expect((await painel(db, dono, 'hoje', agora)).ocultos).toEqual([]);
  });
});

