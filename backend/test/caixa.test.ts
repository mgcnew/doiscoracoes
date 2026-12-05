import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { abrirCaixa, conferirContagem, devolucoesPendentes, fecharCaixa, historicoDeFechamentos, reconhecerDiferenca, registrarMovimento, reverterMovimento, situacaoDoCaixa } from '../src/caixa/caixa.ts';
import { createDb } from '../src/db/index.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());

let dono: Ator;
let rafael: Ator;
let juliana: Ator;
let camila: Ator;

beforeEach(async () => {
  await limparBanco(db);
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  const caixa = async (nome: string) => carregarAtor(db, (await criarPessoa(db, dono, { nome, cargo: 'Operador de caixa', perfil: 'caixa' })).pessoa.id);
  rafael = await caixa('Rafael');
  juliana = await caixa('Juliana');
  camila = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' })).pessoa.id);
});

describe('abrir (FIN-009, EST-01)', () => {
  it('fundo variável contado na abertura; um caixa aberto por vez', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 20000 });
    // O proprietário vê o esperado; o operador conta às cegas (CX-001).
    expect((await situacaoDoCaixa(db, dono)).aberto).toMatchObject({ fundoContado: 20000, fundoEsperado: null, esperado: 20000 });
    await expect(abrirCaixa(db, juliana, { periodo: 'noite', fundoContado: 0 })).rejects.toMatchObject({ code: 'caixa_aberto' });
    await expect(abrirCaixa(db, camila, { periodo: 'noite', fundoContado: 0 })).rejects.toMatchObject({ code: 'sem_permissao' });
  });

  it('quem assume confere o que ficou; diferença exige justificativa, sem bloquear', async () => {
    await abrirCaixa(db, juliana, { periodo: 'dia', fundoContado: 15000 });
    await fecharCaixa(db, juliana, { encontrado: 15000 });
    expect((await situacaoDoCaixa(db)).deixadoNaGaveta).toBe(15000);
    await expect(abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 14000 })).rejects.toMatchObject({ code: 'justificativa_obrigatoria' });
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 14000, justificativa: 'faltou uma nota de 10' });
    expect((await situacaoDoCaixa(db, dono)).aberto).toMatchObject({ fundoEsperado: 15000, justificativaAbertura: 'faltou uma nota de 10' });
  });
});

describe('movimentos (FIN-008, FIN-010)', () => {
  it('suprimento entra, sangria e despesa saem; o esperado é calculado', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 20000 });
    await registrarMovimento(db, rafael, { tipo: 'suprimento', valor: 5000, descricao: 'Moedas do cofre' });
    await registrarMovimento(db, rafael, { tipo: 'despesa', valor: 8000, descricao: 'Gelo', categoria: 'Compras do dia a dia' });
    const { turno } = await registrarMovimento(db, rafael, { tipo: 'sangria', valor: 10000, descricao: 'Ao cofre', destino: 'Cofre, entregue a Vanessa' });
    expect((await situacaoDoCaixa(db, dono)).aberto?.esperado).toBe(20000 + 5000 - 8000 - 10000);
    expect(turno.movimentos.map((m) => [m.tipo, m.valor])).toEqual([
      ['suprimento', 5000],
      ['despesa', -8000],
      ['sangria', -10000],
    ]);
  });

  it('despesa acima do limite só avisa (FIN-010); exige permissão e categoria', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 50000 });
    const r = await registrarMovimento(db, rafael, { tipo: 'despesa', valor: 20000, descricao: 'Botijão', categoria: 'Gás' });
    expect(r.aviso).toMatch(/acima do limite/);
    expect((await situacaoDoCaixa(db, dono)).aberto?.esperado).toBe(30000);
    await expect(registrarMovimento(db, rafael, { tipo: 'despesa', valor: 100, descricao: 'x' } as never)).rejects.toThrow();
  });

  it('sangria exige destino (C-Q07); só quem abriu mexe no turno', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 20000 });
    await expect(registrarMovimento(db, rafael, { tipo: 'sangria', valor: 100, descricao: 'x' } as never)).rejects.toThrow();
    await expect(registrarMovimento(db, juliana, { tipo: 'suprimento', valor: 100, descricao: 'x' })).rejects.toMatchObject({ code: 'sem_permissao' });
    // Proprietário pode no turno de qualquer um.
    await expect(registrarMovimento(db, dono, { tipo: 'suprimento', valor: 100, descricao: 'troco' })).resolves.toBeTruthy();
  });

  it('lançamento posterior com o horário real, entre a abertura e agora (FIN-067)', async () => {
    const abertura = new Date('2026-12-02T21:00:00Z');
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 20000 }, abertura);
    const agora = new Date('2026-12-02T23:45:00Z');
    const { turno } = await registrarMovimento(db, rafael, { tipo: 'suprimento', valor: 1000, descricao: 'troco', ocorridoEm: new Date('2026-12-02T23:10:00Z') }, agora);
    expect(turno.movimentos[0]).toMatchObject({ lancadoDepois: true });
    await expect(registrarMovimento(db, rafael, { tipo: 'suprimento', valor: 1000, descricao: 'x', ocorridoEm: new Date('2026-12-02T20:00:00Z') }, agora)).rejects.toMatchObject({
      code: 'horario_invalido',
    });
  });

  it('desfazer é uma reversão vinculada; nada é apagado (invariante 9)', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 20000 });
    const { turno } = await registrarMovimento(db, rafael, { tipo: 'despesa', valor: 8000, descricao: 'Gelo', categoria: 'Outros' });
    const mov = turno.movimentos[0]!;
    const depois = await reverterMovimento(db, rafael, mov.id, 'lançado errado');
    expect((await situacaoDoCaixa(db, dono)).aberto?.esperado).toBe(20000);
    expect(depois.movimentos).toHaveLength(2);
    expect(depois.movimentos[0]!.revertido).toBe(true);
    await expect(reverterMovimento(db, rafael, mov.id, 'de novo')).rejects.toMatchObject({ code: 'ja_revertido' });
  });
});

describe('fechar (FIN-007, C-Q07)', () => {
  it('sem diferença fecha direto; o que fica na gaveta é o fundo da próxima abertura', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 20000 });
    await registrarMovimento(db, rafael, { tipo: 'suprimento', valor: 30000, descricao: 'x' });
    const t = await fecharCaixa(db, rafael, { encontrado: 50000, sangria: { valor: 30000, destino: 'Cofre' } });
    expect(t).toMatchObject({ encontrado: 20000, diferenca: 0 });
    expect((await situacaoDoCaixa(db)).deixadoNaGaveta).toBe(20000);
    expect((await situacaoDoCaixa(db)).aberto).toBeNull();
  });

  it('diferença exige motivo; "sei" exige justificativa; "não sei" é aceito', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 20000 });
    await expect(fecharCaixa(db, rafael, { encontrado: 18800 })).rejects.toMatchObject({ code: 'motivo_obrigatorio' });
    await expect(fecharCaixa(db, rafael, { encontrado: 18800, motivo: 'sei' })).rejects.toMatchObject({ code: 'justificativa_obrigatoria' });
    const t = await fecharCaixa(db, rafael, { encontrado: 18800, motivo: 'nao' });
    expect(t).toMatchObject({ diferenca: -1200, motivoDiferenca: 'nao' });
    // Não bloqueia o próximo turno: quem assume informa o que contou.
    await expect(abrirCaixa(db, juliana, { periodo: 'dia', fundoContado: 18800 })).resolves.toBeTruthy();
  });

  it('histórico: o operador vê os próprios; com cx_outros, todos; o proprietário dá ciência', async () => {
    await abrirCaixa(db, juliana, { periodo: 'dia', fundoContado: 10000 });
    await fecharCaixa(db, juliana, { encontrado: 9650, motivo: 'nao' });
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 9650 });
    await fecharCaixa(db, rafael, { encontrado: 9650 });
    expect((await historicoDeFechamentos(db, rafael)).map((t) => t.abertoPor.nome)).toEqual(['Rafael']);
    const todos = await historicoDeFechamentos(db, dono);
    expect(todos).toHaveLength(2);
    await expect(reconhecerDiferenca(db, rafael, todos[1]!.id)).rejects.toMatchObject({ code: 'sem_permissao' });
    expect((await reconhecerDiferenca(db, dono, todos[1]!.id)).reconhecidoEm).not.toBeNull();
  });
});

describe('contagem às cegas (CX-001)', () => {
  it('o operador não vê esperado nem vendas; conferido, vê; conta de novo uma vez e a primeira fica guardada', async () => {
    const t = await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 20000 });
    expect(t).toMatchObject({ asCegas: true, esperado: null });
    await db.insertInto('movimento_caixa').values({ turno_id: t.id, tipo: 'venda', valor_centavos: 4490, descricao: 'Venda #1050', autor_id: rafael.id, ocorrido_em: new Date() }).execute();
    await registrarMovimento(db, rafael, { tipo: 'sangria', valor: 5000, descricao: 'Cofre', destino: 'Cofre' });
    const cego = (await situacaoDoCaixa(db, rafael)).aberto;
    expect(cego).toMatchObject({ esperado: null, asCegas: true });
    expect(cego?.movimentos.map((m) => m.tipo)).toEqual(['sangria']);
    expect((await situacaoDoCaixa(db, dono)).aberto).toMatchObject({ esperado: 19490, asCegas: false });

    const primeira = await conferirContagem(db, rafael, { encontrado: 19000 });
    expect(primeira).toMatchObject({ esperado: 19490, contagens: 1, primeiraContagem: 19000 });
    expect((await situacaoDoCaixa(db, rafael)).aberto).toMatchObject({ asCegas: false, esperado: 19490 });
    await conferirContagem(db, rafael, { encontrado: 19490 });
    await expect(conferirContagem(db, rafael, { encontrado: 19490 })).rejects.toMatchObject({ code: 'recontagem_usada' });
    // Fecha com a última contagem conferida, mesmo que a tela mande outro valor.
    const f = await fecharCaixa(db, rafael, { encontrado: 1 });
    expect(f).toMatchObject({ encontrado: 19490, diferenca: 0, primeiraContagem: 19000, ultimaContagem: 19490 });
  });

  it('abertura às cegas: não mostra quanto ficou; a diferença aparece depois de informar', async () => {
    await abrirCaixa(db, juliana, { periodo: 'dia', fundoContado: 15000 });
    await fecharCaixa(db, juliana, { encontrado: 15000 });
    expect((await situacaoDoCaixa(db, rafael)).deixadoNaGaveta).toBeNull();
    expect((await situacaoDoCaixa(db, dono)).deixadoNaGaveta).toBe(15000);
    await expect(abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 14000 })).rejects.toThrow('Você contou R$ 140,00 e o turno anterior deixou R$ 150,00 (R$ 10,00 a menos)');
  });

  it('devoluções pedidas e não feitas aparecem para o caixa', async () => {
    expect(await devolucoesPendentes(db)).toEqual([]);
  });
});
