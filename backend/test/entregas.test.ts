import { avisoEscala, gravarEscala, lerEscala } from '../src/funcionarios/escala.ts';
import { horaLocal } from '../src/catalogo/preco.ts';
import { salvarFicha } from '../src/funcionarios/funcionarios.ts';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { abrirCaixa, situacaoDoCaixa } from '../src/caixa/caixa.ts';
import { criarCategoria, criarProduto } from '../src/catalogo/catalogo.ts';
import { entregadoresParaDespacho } from '../src/routes/pedidos.ts';
import { createDb } from '../src/db/index.ts';
import {
  ajustarRemuneracao,
  concluirEntrega,
  devolverFundo,
  entregarFundo,
  encerrarPeriodo,
  iniciarPeriodo,
  minhasEntregas,
  pagarRemuneracao,
  periodosDoEntregador,
  receberRepasse,
  situacaoDasEntregas,
  trocarEntregador,
  voltouSemEntregar,
} from '../src/entregas/entregas.ts';
import { buscarConta, receberPagamento, reverterPagamento } from '../src/pagamentos/pagamentos.ts';
import { alterarEndereco, criarPedido, mudarEtapa } from '../src/pedidos/pedidos.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());

let dono: Ator;
let rafael: Ator;
let camila: Ator;
let marcos: Ator;
let diego: Ator;
let produto: string;
let n = 0;
const chave = () => `ent-${++n}-${Date.now()}`;

beforeEach(async () => {
  await limparBanco(db);
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  const pessoa = async (nome: string, perfil: 'caixa' | 'atendente' | 'entregador') =>
    carregarAtor(db, (await criarPessoa(db, dono, { nome, cargo: nome, perfil })).pessoa.id);
  rafael = await pessoa('Rafael', 'caixa');
  camila = await pessoa('Camila', 'atendente');
  marcos = await pessoa('Marcos', 'entregador');
  diego = await pessoa('Diego', 'entregador');
  const cat = await criarCategoria(db, dono, { nome: 'Pizzas' });
  // R$ 39,00 de produtos + R$ 8,00 de entrega = R$ 47,00 (critério 20).
  produto = (await criarProduto(db, dono, { categoriaId: cat.id, nome: 'Calabresa', tipo: 'item', precos: [{ tamanhoId: null, centavos: 3900 }] })).id;
});

async function naRua(com: Ator, opcoes: { taxa?: number; descontoEntrega?: { valor: number; motivo: string } } = {}) {
  // Desconto na entrega exige permissão de desconto: o proprietário lança.
  const p = await criarPedido(db, opcoes.descontoEntrega ? dono : camila, {
    canal: 'delivery',
    pagamentoCombinado: 'Dinheiro na entrega',
    clienteNome: 'Luciana',
    endereco: 'Rua A, 10',
    taxaEntregaCentavos: opcoes.taxa ?? 800,
    ...(opcoes.descontoEntrega && { descontoEntrega: opcoes.descontoEntrega }),
    itens: [{ quantidade: 1, sabores: [produto] }],
  });
  await mudarEtapa(db, camila, p.id, 'pronto');
  return mudarEtapa(db, camila, p.id, 'entrega', { entregadorId: com.id });
}

describe('pendência do entregador (FIN-053, FIN-054)', () => {
  it('quem atende conclui pelo quadro de pedidos: o dinheiro fica como pendência do entregador da entrega, não de quem clicou', async () => {
    const p = await naRua(marcos);
    const disponiveis = (await entregadoresParaDespacho(db)).entregadores;
    expect(disponiveis.find(e => e.id === marcos.id)).toMatchObject({ naRua: 1, saidas: 1 });
    expect(disponiveis.find(e => e.id === diego.id)).toMatchObject({ naRua: 0, saidas: 0 });
    const entregue = await concluirEntrega(db, camila, p.id, { pagamento: { chave: chave(), meio: 'dinheiro' } });
    expect(entregue).toMatchObject({ etapa: 'concluido', pago: 4700 });
    expect((await entregadoresParaDespacho(db)).entregadores.find(e => e.id === marcos.id)).toMatchObject({ naRua: 0, saidas: 1 });
    const { entregadores } = await situacaoDasEntregas(db, dono);
    expect(entregadores.find((e) => e.id === marcos.id)).toMatchObject({ pendenteTotal: 4700 });
  });

  const remuneracao = async (e: Ator) => (await situacaoDasEntregas(db, dono)).entregadores.find(x => x.id === e.id)!.periodo!.remuneracao;

  it('escala semanal, exceção, acesso pessoal e substituição sem pagamento duplicado', async () => {
    const data = horaLocal(new Date()).data;
    const semana = (n: number) => new Date(Date.parse(data) + n * 604800000).toISOString().slice(0, 10);
    const turno = { pessoa: camila.id, data, turno: 'almoco' };
    const plano = { ...turno, acao: 'planejar', funcao: 'Garçom', semanal: true };
    await expect(gravarEscala(db, rafael, plano)).rejects.toMatchObject({ code: 'sem_permissao' });
    await gravarEscala(db, dono, plano);
    await gravarEscala(db, dono, { ...plano, data: semana(1), semanal: false, funcao: 'Férias' });
    const ler = async (n: number) => (await lerEscala(db, camila, { inicio: semana(n) })).pessoas;
    expect(await ler(0)).toHaveLength(1);
    expect((await ler(1))[0]!.turnos[0]!.previsto).toBe('Férias');
    expect((await ler(2))[0]!.turnos[0]!.previsto).toBe('Garçom');
    await salvarFicha(db, dono, marcos.id, { salario: 5000, diariaNoite: 6550, periodicidade: 'diario', dias: [] });
    const cobrir = { ...turno, acao: 'presente', substituto: marcos.id, funcao: 'Garçom' };
    await expect(gravarEscala(db, camila, cobrir)).rejects.toMatchObject({ code: 'sem_permissao' });
    await gravarEscala(db, rafael, cobrir);
    await expect(gravarEscala(db, rafael, cobrir)).rejects.toMatchObject({ code: 'escala_conflito' });
    expect((await ler(0))[0]!.turnos[0]!.estado).toBe('substituido');
    expect(await db.selectFrom('conta_pagar').select(['fornecedor', 'valor_centavos']).execute()).toEqual([{ fornecedor: 'Marcos', valor_centavos: 5000 }]);
    await gravarEscala(db, rafael, { pessoa: marcos.id, data, turno: 'noite', acao: 'presente', funcao: 'Entregador' });
    expect(await remuneracao(marcos)).toMatchObject({ devida: 6550 });
  });

  it('escala com falta não gera diária ao abrir o período nem bloqueia o despacho', async () => {
    const data = horaLocal(new Date()).data;
    await abrirCaixa(db, rafael, { periodo: 'dia', fundoContado: 0 });
    await salvarFicha(db, dono, marcos.id, { salario: 5000, periodicidade: 'diario', dias: [] });
    const turno = { pessoa: marcos.id, data, turno: 'almoco' };
    await gravarEscala(db, dono, { ...turno, acao: 'planejar', semanal: true, funcao: 'Entregador' });
    expect(await avisoEscala(db, marcos)).toEqual({ fora: false });
    await iniciarPeriodo(db, dono, marcos.id);
    await gravarEscala(db, rafael, { ...turno, acao: 'falta' });
    expect(await avisoEscala(db, marcos)).toEqual({ fora: true });
    await naRua(marcos);
    expect(await remuneracao(marcos)).toMatchObject({ devida: 0 });
  });

  it('mantém a diária original à noite quando não há valor específico', async () => {
    await salvarFicha(db, dono, marcos.id, { salario: 5000, periodicidade: 'diario', dias: [] });
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 0 });
    const e = await iniciarPeriodo(db, dono, marcos.id);
    expect(e.periodo!.remuneracao.aPagar).toBe(5000);
  });

  it('paga uma diária por turno mesmo com vários despachos e um acerto só', async () => {
    await salvarFicha(db, dono, marcos.id, { salario: 5000, diariaNoite: 6550, periodicidade: 'diario', dias: [] });
    await abrirCaixa(db, rafael, { periodo: 'dia', fundoContado: 0 });
    const e = await iniciarPeriodo(db, dono, marcos.id);
    expect(e.periodo!.remuneracao.aPagar).toBe(5000);
    for (const turno of ['dia', 'dia', 'noite'] as const) {
      await db.updateTable('turno_caixa').set({ periodo: turno }).where('fechado_em', 'is', null).execute();
      const pedido = await naRua(marcos);
      await concluirEntrega(db, marcos, pedido.id, { pagamento: { chave: chave(), meio: 'credito' } });
    }
    const { entregadores } = await situacaoDasEntregas(db, dono);
    const periodo = entregadores.find(e => e.nome === 'Marcos')!.periodo!;
    expect(periodo.remuneracao.ajustes).toHaveLength(2);
    expect(periodo.remuneracao).toMatchObject({ entregas: 2400, aPagar: 13950 });
    await pagarRemuneracao(db, rafael, periodo.id, { chave: chave(), valor: 13950, meio: 'pix' });
    expect(await db.selectFrom('conta_pagar').select('id').execute()).toHaveLength(0);
  });

  it('divide entre dinheiro e voucher, sem lançar nada se uma parte falhar', async () => {
    const p = await naRua(marcos);
    const dinheiro = { chave: chave(), meio: 'dinheiro' as const, valor: 2000 };
    const vale = { chave: chave(), meio: 'vale' as const, valor: 2700 };
    await expect(concluirEntrega(db, marcos, p.id, { pagamento: [dinheiro] })).rejects.toMatchObject({ code: 'total_invalido' });
    await expect(concluirEntrega(db, marcos, p.id, { pagamento: [dinheiro, { ...vale, bandeira: 'Inexistente' }] })).rejects.toMatchObject({ code: 'bandeira_invalida' });
    const feito = await concluirEntrega(db, marcos, p.id, { pagamento: [dinheiro, vale] });
    expect(feito).toMatchObject({ etapa: 'concluido', pago: 4700 });
    const { entregadores } = await situacaoDasEntregas(db, dono);
    expect(entregadores.find(e => e.nome === 'Marcos')!.pendencias).toMatchObject([{ meio: 'dinheiro', pendente: 2000 }]);
  });

  it('divide débito e crédito sem gerar pendências', async () => {
    const p = await naRua(marcos);
    await concluirEntrega(db, rafael, p.id, { pagamento: [
      { chave: chave(), meio: 'debito', valor: 1234 },
      { chave: chave(), meio: 'credito', valor: 3466 },
    ] });
    const { entregadores } = await situacaoDasEntregas(db, dono);
    expect(entregadores.find(e => e.nome === 'Marcos')!.pendencias).toEqual([]);
  });

  it('Pix do motoboy vai para a maquininha sem gerar repasse e só o caixa pode marcar Pix pessoal', async () => {
    const p = await naRua(marcos);
    await expect(concluirEntrega(db, marcos, p.id, { pagamento: { chave: chave(), meio: 'pix', destinoPix: 'entregador' } })).rejects.toMatchObject({ code: 'sem_permissao' });
    const entregue = await concluirEntrega(db, marcos, p.id, { pagamento: { chave: chave(), meio: 'pix' } });
    expect(entregue).toMatchObject({ etapa: 'concluido', pago: 4700 });
    const { entregadores } = await situacaoDasEntregas(db, dono);
    expect(entregadores.find(e => e.nome === 'Marcos')!.pendencias).toEqual([]);
  });

  it('Pix na conta do entregador quita o pedido, gera pendência e não mexe no caixa (critério 2)', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 10000 });
    const p = await naRua(marcos);
    const entregue = await concluirEntrega(db, rafael, p.id, { pagamento: { chave: chave(), meio: 'pix', destinoPix: 'entregador' } });
    expect(entregue).toMatchObject({ etapa: 'concluido', pago: 4700 });
    const { entregadores } = await situacaoDasEntregas(db, dono);
    const m = entregadores.find((e) => e.nome === 'Marcos')!;
    expect(m.pendencias).toMatchObject([{ pedido: p.numero, meio: 'pix', pendente: 4700 }]);
    expect((await situacaoDoCaixa(db)).aberto!.esperado).toBe(10000);

    // Repasse pela maquininha: reduz a pendência sem criar venda nem pagamento do pedido.
    await receberRepasse(db, rafael, marcos.id, { chave: chave(), valor: 4700, meio: 'maquininha', referencia: 'NSU 123' });
    const conta = await buscarConta(db, { tipo: 'pedido', id: p.id });
    expect(conta.pagamentos).toHaveLength(1);
    expect((await situacaoDasEntregas(db, dono)).entregadores.find((e) => e.nome === 'Marcos')!.pendenteTotal).toBe(0);
    expect((await situacaoDoCaixa(db)).aberto!.esperado).toBe(10000);
  });

  it('repasse parcial: de R$ 50, R$ 30 deixa R$ 20 ligados ao pedido (critério 3)', async () => {
    const p = await naRua(marcos, { taxa: 1100 });
    await concluirEntrega(db, rafael, p.id, { pagamento: { chave: chave(), meio: 'pix', destinoPix: 'entregador' } });
    const depois = await receberRepasse(db, rafael, marcos.id, { chave: chave(), valor: 3000, meio: 'conta' });
    expect(depois.pendencias).toMatchObject([{ pedido: p.numero, pendente: 2000, repassado: 3000 }]);
  });

  it('gorjeta com o entregador fica fora: espera R$ 47; R$ 45 deixa R$ 2 pendentes (critério 20, FIN-065)', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 0 });
    const p = await naRua(marcos);
    // Cliente pagou R$ 50 e disse "fica com o troco": o sistema registra só o valor do pedido.
    await concluirEntrega(db, marcos, p.id, { pagamento: { chave: chave(), meio: 'dinheiro' } });
    let m = (await situacaoDasEntregas(db, dono)).entregadores.find((e) => e.nome === 'Marcos')!;
    expect(m.pendenteTotal).toBe(4700);
    await expect(receberRepasse(db, rafael, marcos.id, { chave: chave(), valor: 5000, meio: 'dinheiro' })).rejects.toMatchObject({ code: 'repasse_maior' });
    m = await receberRepasse(db, rafael, marcos.id, { chave: chave(), valor: 4500, meio: 'dinheiro' });
    expect(m.pendenteTotal).toBe(200);
    const caixa = (await situacaoDoCaixa(db)).aberto!;
    expect(caixa.esperado).toBe(4500);
    expect(caixa.movimentos.map((x) => x.tipo)).toEqual(['devolucao_entregador']);
  });

  it('repasse repetido com a mesma chave não duplica; dinheiro exige caixa aberto', async () => {
    const p = await naRua(marcos);
    await concluirEntrega(db, marcos, p.id, { pagamento: { chave: chave(), meio: 'dinheiro' } });
    await expect(receberRepasse(db, rafael, marcos.id, { chave: chave(), valor: 100, meio: 'dinheiro' })).rejects.toMatchObject({ code: 'caixa_fechado' });
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 0 });
    const k = chave();
    await receberRepasse(db, rafael, marcos.id, { chave: k, valor: 1000, meio: 'dinheiro' });
    const m = await receberRepasse(db, rafael, marcos.id, { chave: k, valor: 1000, meio: 'dinheiro' });
    expect(m.pendenteTotal).toBe(3700);
  });

  it('quem não tem permissão não recebe repasse nem faz acerto (critério 12)', async () => {
    await expect(receberRepasse(db, camila, marcos.id, { chave: chave(), valor: 100, meio: 'conta' })).rejects.toMatchObject({ code: 'sem_permissao' });
    await expect(iniciarPeriodo(db, camila, marcos.id)).rejects.toMatchObject({ code: 'sem_permissao' });
  });

  it('pagamento já repassado em parte não se desfaz pelo pagamento', async () => {
    const p = await naRua(marcos);
    await concluirEntrega(db, rafael, p.id, { pagamento: { chave: chave(), meio: 'pix', destinoPix: 'entregador' } });
    await receberRepasse(db, rafael, marcos.id, { chave: chave(), valor: 1000, meio: 'conta' });
    const conta = await buscarConta(db, { tipo: 'pedido', id: p.id });
    await expect(reverterPagamento(db, dono, conta.pagamentos[0]!.id, 'engano')).rejects.toMatchObject({ code: 'nao_reversivel' });
  });
});

describe('entregar e receber (FIN-048)', () => {
  it('pedido com falta não conclui sem dizer o pagamento; cartão vai para a maquininha, sem pendência', async () => {
    const p = await naRua(marcos);
    await expect(concluirEntrega(db, marcos, p.id, {})).rejects.toMatchObject({ code: 'pagamento_obrigatorio' });
    await concluirEntrega(db, marcos, p.id, { pagamento: { chave: chave(), meio: 'credito' } });
    const m = (await situacaoDasEntregas(db, dono)).entregadores.find((e) => e.nome === 'Marcos')!;
    expect(m.pendenteTotal).toBe(0);
    expect(m.periodo!.entregas[0]).toMatchObject({ etapa: 'concluido', pago: 4700 });
  });

  it('o entregador não recebe pagamento de pedido que não é dele', async () => {
    const p = await naRua(diego);
    await expect(concluirEntrega(db, marcos, p.id, { pagamento: { chave: chave(), meio: 'pix' } })).rejects.toMatchObject({ code: 'sem_permissao' });
  });
});

describe('remuneração (FIN-043, C-Q04)', () => {
  it('é a taxa calculada, mesmo com frete grátis, e fica registrado quem deu o desconto (critério 19)', async () => {
    const p = await naRua(marcos, { taxa: 900, descontoEntrega: { valor: 900, motivo: 'frete grátis acima de R$ 100' } });
    expect(p).toMatchObject({ taxaEntrega: 0, taxaCalculada: 900, descontoEntregaMotivo: 'frete grátis acima de R$ 100' });
    await concluirEntrega(db, marcos, p.id, { pagamento: { chave: chave(), meio: 'credito' } });
    const m = (await situacaoDasEntregas(db, dono)).entregadores.find((e) => e.nome === 'Marcos')!;
    expect(m.periodo!.remuneracao).toMatchObject({ entregas: 900, devida: 900, aPagar: 900 });
  });

  it('desconto na entrega exige permissão de desconto', async () => {
    await expect(
      criarPedido(db, camila, { canal: 'delivery', pagamentoCombinado: 'Pix na entrega', clienteNome: 'L', endereco: 'R', taxaEntregaCentavos: 800, descontoEntrega: { valor: 800, motivo: 'x' }, itens: [{ quantidade: 1, sabores: [produto] }] }),
    ).rejects.toMatchObject({ code: 'sem_permissao' });
  });

  it('pagar a remuneração não desconta o dinheiro que ele deve (critério 4)', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 10000 });
    const p = await naRua(marcos);
    await concluirEntrega(db, marcos, p.id, { pagamento: { chave: chave(), meio: 'dinheiro' } });
    const m = (await situacaoDasEntregas(db, dono)).entregadores.find((e) => e.nome === 'Marcos')!;
    const periodo = await pagarRemuneracao(db, rafael, m.periodo!.id, { chave: chave(), valor: 800, meio: 'dinheiro' });
    expect(periodo.remuneracao).toMatchObject({ devida: 800, paga: 800, aPagar: 0 });
    // A pendência continua inteira: R$ 47,00.
    expect((await situacaoDasEntregas(db, dono)).entregadores.find((e) => e.nome === 'Marcos')!.pendenteTotal).toBe(4700);
    expect((await situacaoDoCaixa(db)).aberto!.esperado).toBe(10000 - 800);
    await expect(pagarRemuneracao(db, rafael, m.periodo!.id, { chave: chave(), valor: 1, meio: 'pix' })).rejects.toMatchObject({ code: 'maior_que_devido' });
  });

  it('ajuste com motivo (entrega frustrada, FIN-042)', async () => {
    const p = await naRua(marcos);
    await mudarEtapa(db, camila, p.id, 'pronto');
    const n2 = await naRua(marcos);
    const m = (await situacaoDasEntregas(db, dono)).entregadores.find((e) => e.nome === 'Marcos')!;
    const periodo = await ajustarRemuneracao(db, dono, m.periodo!.id, { valor: 400, motivo: `#${p.numero}: cliente ausente, metade da taxa` });
    expect(periodo.remuneracao).toMatchObject({ entregas: 0, devida: 400 });
    expect(n2.etapa).toBe('entrega');
  });
});

describe('período (C-Q16.3, FIN-044, FIN-057)', () => {
  it('abre no primeiro despacho; encerrar com pendência pede justificativa e não quita', async () => {
    const p = await naRua(marcos);
    let m = (await situacaoDasEntregas(db, dono)).entregadores.find((e) => e.nome === 'Marcos')!;
    await expect(encerrarPeriodo(db, dono, m.periodo!.id)).rejects.toMatchObject({ code: 'entrega_na_rua' });
    await concluirEntrega(db, rafael, p.id, { pagamento: { chave: chave(), meio: 'pix', destinoPix: 'entregador' } });
    await expect(encerrarPeriodo(db, dono, m.periodo!.id)).rejects.toMatchObject({ code: 'justificativa_obrigatoria' });
    const fechado = await encerrarPeriodo(db, dono, m.periodo!.id, 'repassa o Pix amanhã');
    expect(fechado).toMatchObject({ pendente: 4700, justificativa: 'repassa o Pix amanhã' });
    m = (await situacaoDasEntregas(db, dono)).entregadores.find((e) => e.nome === 'Marcos')!;
    expect(m).toMatchObject({ periodo: null, pendenteAnterior: 4700 });
  });

  it('novo período com pendência antiga exige ciência; a pendência fica no período de origem (critério 24)', async () => {
    const p = await naRua(marcos);
    await concluirEntrega(db, marcos, p.id, { pagamento: { chave: chave(), meio: 'dinheiro' } });
    const antigo = (await situacaoDasEntregas(db, dono)).entregadores.find((e) => e.nome === 'Marcos')!.periodo!.id;
    await encerrarPeriodo(db, dono, antigo, 'faltou devolver');
    // Despachar sem período aberto e com pendência é recusado.
    await expect(naRua(marcos)).rejects.toMatchObject({ code: 'periodo_com_pendencias' });
    await expect(iniciarPeriodo(db, dono, marcos.id)).rejects.toMatchObject({ code: 'ciencia_obrigatoria' });
    const m = await iniciarPeriodo(db, dono, marcos.id, true);
    expect(m.periodo).toMatchObject({ pendenciasAnteriores: 4700, cienciaPor: 'Valdeci' });
    expect(m.pendencias[0]).toMatchObject({ periodoId: antigo, pendente: 4700 });
    await expect(naRua(marcos)).resolves.toMatchObject({ etapa: 'entrega' });
  });

  it('o entregador vê só o próprio período e os anteriores (FIN-046)', async () => {
    const p = await naRua(marcos);
    await concluirEntrega(db, marcos, p.id, { pagamento: { chave: chave(), meio: 'credito' } });
    const periodo = (await situacaoDasEntregas(db, dono)).entregadores.find((e) => e.nome === 'Marcos')!.periodo!.id;
    await encerrarPeriodo(db, dono, periodo);
    const minhas = await minhasEntregas(db, marcos);
    expect(minhas).toMatchObject({ nome: 'Marcos', periodo: null });
    expect(minhas.anteriores[0]!.remuneracao.devida).toBe(800);
    await expect(minhasEntregas(db, camila)).rejects.toMatchObject({ code: 'sem_permissao' });
    await expect(situacaoDasEntregas(db, marcos)).rejects.toMatchObject({ code: 'sem_permissao' });
  });
});

describe('API', () => {
  it('o entregador conclui pela rota e vê a própria pendência', async () => {
    const { buildApp } = await import('../src/app.ts');
    const { hashPin } = await import('../src/acesso/pin.ts');
    const { entrar } = await import('../src/acesso/sessao.ts');
    const { acessoTeste } = await import('./db.ts');
    await db.updateTable('pessoa').set({ pin_hash: await hashPin('2580'), pin_provisorio: false }).where('id', '=', marcos.id).execute();
    const { token } = await entrar(db, acessoTeste, marcos.id, '2580');
    const app = buildApp({ db, acesso: acessoTeste });
    const headers = { authorization: `Bearer ${token}` };
    const p = await naRua(marcos);
    const r = await app.inject({ method: 'POST', url: `/entregas/pedidos/${p.id}/concluir`, headers, payload: { pagamento: { chave: chave(), meio: 'dinheiro' } } });
    expect(r.statusCode).toBe(200);
    const minhas = await app.inject({ method: 'GET', url: '/entregas/minhas', headers });
    expect(minhas.json()).toMatchObject({ pendenteTotal: 4700 });
    expect((await app.inject({ method: 'GET', url: '/entregas', headers })).statusCode).toBe(403);
    await app.close();
  });
});

describe('fundo de troco do entregador (FIN-049)', () => {
  it('sai da gaveta, volta no acerto; o que não volta fica com ele e pede justificativa', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 20000 });
    await expect(entregarFundo(db, marcos, marcos.id, { chave: chave(), valor: 5000 })).rejects.toMatchObject({ code: 'sem_permissao' });
    const m = await entregarFundo(db, rafael, marcos.id, { chave: chave(), valor: 5000 });
    expect(m.fundo).toBe(5000);
    expect(m.periodo).not.toBeNull();
    expect((await situacaoDoCaixa(db)).aberto!.esperado).toBe(15000);

    await expect(devolverFundo(db, rafael, marcos.id, { chave: chave(), valor: 6000 })).rejects.toMatchObject({ code: 'fundo_maior' });
    const depois = await devolverFundo(db, rafael, marcos.id, { chave: chave(), valor: 3000 });
    expect(depois.fundo).toBe(2000);
    expect((await situacaoDoCaixa(db)).aberto!.esperado).toBe(18000);

    const periodo = depois.periodo!;
    await expect(encerrarPeriodo(db, dono, periodo.id)).rejects.toMatchObject({ code: 'justificativa_obrigatoria' });
    const encerrado = await encerrarPeriodo(db, dono, periodo.id, 'Perdeu uma nota; acerta amanhã');
    expect(encerrado.fundo.map((f) => [f.tipo, f.valor])).toEqual([
      ['entrega', 5000],
      ['devolucao', 3000],
    ]);
    // O fundo não é venda nem remuneração: o período não deve nada a ele.
    expect(encerrado.remuneracao.devida).toBe(0);
  });

  it('sem caixa aberto, não entrega o fundo', async () => {
    await expect(entregarFundo(db, dono, marcos.id, { chave: chave(), valor: 5000 })).rejects.toMatchObject({ code: 'caixa_fechado' });
  });
});

describe('comprovante de acerto (FIN-046)', () => {
  it('o período encerrado traz entregas, repasses e fundo; o entregador vê só os dele', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 10000 });
    const p = await naRua(marcos);
    await concluirEntrega(db, marcos, p.id, { pagamento: { chave: chave(), meio: 'dinheiro' } });
    await receberRepasse(db, rafael, marcos.id, { chave: chave(), valor: 4700, meio: 'dinheiro' });
    const periodoId = (await situacaoDasEntregas(db, dono)).entregadores.find((e) => e.nome === 'Marcos')!.periodo!.id;
    await encerrarPeriodo(db, dono, periodoId);
    const [c] = await periodosDoEntregador(db, dono, marcos.id);
    expect(c).toMatchObject({ id: periodoId, entregas: [{ numero: p.numero }], repasses: [{ valor: 4700, meio: 'dinheiro' }] });
    await expect(periodosDoEntregador(db, diego, marcos.id)).rejects.toMatchObject({ code: 'sem_permissao' });
    expect((await minhasEntregas(db, marcos)).anteriores.map((a) => a.id)).toEqual([periodoId]);
  });
});

describe('mudança de endereço (FIN-039)', () => {
  it('recalcula a taxa, mantém o desconto, deixa a diferença na conta e muda a remuneração', async () => {
    const p = await naRua(marcos, { taxa: 800, descontoEntrega: { valor: 300, motivo: 'Cliente antigo' } });
    expect(p).toMatchObject({ taxaEntrega: 500, taxaCalculada: 800 });
    await expect(alterarEndereco(db, marcos, p.id, { endereco: 'Rua B, 20', taxaEntregaCentavos: 1200 }, new Date(), null)).rejects.toMatchObject({ code: 'sem_permissao' });
    const novo = await alterarEndereco(db, camila, p.id, { endereco: 'Rua B, 20', taxaEntregaCentavos: 1200 }, new Date(), null);
    expect(novo).toMatchObject({ endereco: 'Rua B, 20', taxaCalculada: 1200, taxaEntrega: 900, total: 3900 + 900 });
    expect(novo.eventos.at(-1)?.evento).toContain('Rua B, 20');
    const m = (await situacaoDasEntregas(db, dono)).entregadores.find((e) => e.nome === 'Marcos')!;
    expect(m.naRua[0]).toMatchObject({ remuneracao: 1200 });
  });

  it('pedido já pago: a diferença fica a devolver na conta', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 10000 });
    const p = await naRua(marcos, { taxa: 1200 });
    await receberPagamento(db, rafael, { tipo: 'pedido', id: p.id }, { chave: chave(), meio: 'dinheiro', valor: 5100 });
    await alterarEndereco(db, camila, p.id, { endereco: 'Rua C, 5', taxaEntregaCentavos: 800 }, new Date(), null);
    expect((await buscarConta(db, { tipo: 'pedido', id: p.id })).aDevolver).toBe(400);
  });
});

describe('entrega que não deu certo (ENT-003, FIN-041, FIN-042)', () => {
  const remuneracao = async (e: Ator) => (await situacaoDasEntregas(db, dono)).entregadores.find((x) => x.id === e.id)!.periodo!.remuneracao;

  it('cliente não encontrado: volta para Pronto com o motivo; a viagem paga ao entregador vira ajuste; a 2ª saída pode cobrar nova taxa', async () => {
    const p = await naRua(marcos);
    await expect(voltouSemEntregar(db, marcos, p.id, { motivo: 'x', pagarAoEntregador: 0 })).rejects.toMatchObject({ code: 'sem_permissao' });
    const voltou = await voltouSemEntregar(db, camila, p.id, { motivo: 'cliente não atendeu', pagarAoEntregador: 800 });
    expect(voltou).toMatchObject({ etapa: 'pronto', entregador: null });
    expect(voltou.eventos.at(-1)?.evento).toBe('Voltou da rua sem entregar: cliente não atendeu (Marcos)');
    expect(await remuneracao(marcos)).toMatchObject({ entregas: 0, devida: 800 });
    expect((await remuneracao(marcos)).ajustes[0]).toMatchObject({ valor: 800, motivo: `Entrega frustrada, pedido #${p.numero}: cliente não atendeu` });

    // Segunda tentativa, com outro entregador e nova taxa de R$ 8,00 para o cliente; quem entrega recebe a taxa uma vez.
    const saiu = await mudarEtapa(db, camila, p.id, 'entrega', { entregadorId: diego.id, novaTaxa: 800 });
    expect(saiu).toMatchObject({ taxaEntrega: 1600, total: 5500 });
    expect(saiu.eventos.at(-1)?.evento).toBe('Saiu com Diego, com nova taxa de entrega de 8,00');
    const entregue = await concluirEntrega(db, diego, p.id, { pagamento: { chave: chave(), meio: 'pix' } });
    expect(entregue).toMatchObject({ etapa: 'concluido', pago: 5500 });
    expect(await remuneracao(diego)).toMatchObject({ entregas: 800, devida: 800 });
  });

  it('nova taxa só depois de uma tentativa', async () => {
    const p = await criarPedido(db, camila, { canal: 'delivery', pagamentoCombinado: 'Pix na entrega', clienteNome: 'L', endereco: 'Rua A, 10', taxaEntregaCentavos: 800, itens: [{ quantidade: 1, sabores: [produto] }] });
    await mudarEtapa(db, camila, p.id, 'pronto');
    await expect(mudarEtapa(db, camila, p.id, 'entrega', { entregadorId: marcos.id, novaTaxa: 800 })).rejects.toMatchObject({ code: 'sem_tentativa' });
  });

  it('moto quebrou: outro entregador assume na rua; a entrega e o dinheiro ficam com quem concluir; o primeiro recebe o decidido', async () => {
    const p = await naRua(marcos);
    await expect(trocarEntregador(db, camila, p.id, { entregadorId: marcos.id, motivo: 'x', pagarAoAnterior: 0 })).rejects.toMatchObject({ code: 'mesmo_entregador' });
    const trocado = await trocarEntregador(db, camila, p.id, { entregadorId: diego.id, motivo: 'moto quebrou', pagarAoAnterior: 400 });
    expect(trocado).toMatchObject({ etapa: 'entrega', entregador: { nome: 'Diego' } });
    expect(trocado.eventos.at(-1)?.evento).toBe('Entrega passou de Marcos para Diego: moto quebrou');
    await concluirEntrega(db, diego, p.id, { pagamento: { chave: chave(), meio: 'dinheiro' } });
    const { entregadores } = await situacaoDasEntregas(db, dono);
    expect(entregadores.find((e) => e.id === diego.id)).toMatchObject({ pendenteTotal: 4700 });
    expect(entregadores.find((e) => e.id === marcos.id)).toMatchObject({ pendenteTotal: 0 });
    expect(await remuneracao(diego)).toMatchObject({ entregas: 800 });
    expect(await remuneracao(marcos)).toMatchObject({ entregas: 0, devida: 400 });
  });
});
