import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario, darAcesso, listarPessoas, tirarAcesso } from '../src/acesso/pessoas.ts';
import { buildApp } from '../src/app.ts';
import { entrar, trocarPin, sessaoDoToken } from '../src/acesso/sessao.ts';
import { acessoTeste } from './db.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { pessoasParaEntrar } from '../src/acesso/sessao.ts';
import { createDb } from '../src/db/index.ts';
import { desfazerPagamentoConta, listarContasPagar, pagarContaPagar } from '../src/financeiro/financeiro.ts';
import { adiantar } from '../src/financeiro/repasses.ts';
import { pagarSalario, situacaoDoSalario } from '../src/funcionarios/pagarSalario.ts';
import { abrirDocumento, anexarDocumento, arquivarDocumento, listarDocumentos } from '../src/funcionarios/documentos.ts';
import { buscarFicha, cadastrarFuncionario, cpfValido, desligarFuncionario, listarFuncionarios, salvarFicha } from '../src/funcionarios/funcionarios.ts';
import { datasDePagamento, descricaoDoPagamento, gerarContasDeSalario, horizonte } from '../src/funcionarios/salarios.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'dc-docs-'));
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
  await db.destroy();
});

// Quinta, 03/12/2026, 15h em São Paulo.
const agora = new Date('2026-12-03T18:00:00Z');
const CPF = '529.982.247-25';

let dono: Ator;
let gerente: Ator;
beforeEach(async () => {
  await limparBanco(db);
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  gerente = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Lia', cargo: 'Gerente', perfil: 'gerente' })).pessoa.id);
});

const semAcesso = async (nome = 'Josefa', ficha?: unknown) => (await cadastrarFuncionario(db, dono, { nome, funcao: 'Ajudante de cozinha', acesso: false, ...(ficha !== undefined && { ficha }) }, agora)).pessoa.id;

describe('datas de pagamento (FUN-002)', () => {
  it('mensal no dia 31 vira o último dia dos meses curtos', () => {
    expect(datasDePagamento('mensal', [31], '2026-11-01', '2027-02-28')).toEqual(['2026-11-30', '2026-12-31', '2027-01-31', '2027-02-28']);
  });
  it('quinzenal em dois dias e semanal no dia da semana', () => {
    expect(datasDePagamento('quinzenal', [20, 5], '2026-12-03', '2026-12-31')).toEqual(['2026-12-05', '2026-12-20']);
    // Sexta-feira = 5.
    expect(datasDePagamento('semanal', [5], '2026-12-03', '2026-12-20')).toEqual(['2026-12-04', '2026-12-11', '2026-12-18']);
  });
  it('horizonte é o fim do mês seguinte; descrição diz o período', () => {
    expect(horizonte('2026-12-03')).toBe('2027-01-31');
    expect(descricaoDoPagamento('quinzenal', '2026-12-20', [5, 20])).toBe('2ª quinzena de dezembro');
    expect(descricaoDoPagamento('mensal', '2026-12-05', [5])).toBe('Salário de dezembro');
  });
});

describe('cadastro separado do acesso (FUN-001)', () => {
  it('sem acesso: não aparece para entrar nem em Usuários e permissões; aparece em Funcionários', async () => {
    const id = await semAcesso();
    expect((await pessoasParaEntrar(db)).some((p) => p.id === id)).toBe(false);
    expect((await listarPessoas(db)).some((p) => p.id === id)).toBe(false);
    expect((await listarFuncionarios(db, dono)).find((f) => f.id === id)).toMatchObject({ acesso: false, perfil: null, funcao: 'Ajudante de cozinha' });
  });

  it('dar acesso gera PIN; tirar acesso encerra', async () => {
    const id = await semAcesso();
    const r = await darAcesso(db, dono, id, { perfil: 'atendente', telaInicial: 'pedidos' });
    expect(r.pinInicial).toMatch(/^\d{4}$/);
    expect((await pessoasParaEntrar(db)).some((p) => p.id === id)).toBe(true);
    await tirarAcesso(db, dono, id);
    expect((await pessoasParaEntrar(db)).some((p) => p.id === id)).toBe(false);
  });
});

describe('ficha e quem vê (FUN-003)', () => {
  it('CPF com dígito errado ou repetido é recusado', async () => {
    expect(cpfValido(CPF)).toBe(true);
    expect(cpfValido('529.982.247-26')).toBe(false);
    const a = await semAcesso('Ana', { cpf: CPF });
    expect((await buscarFicha(db, dono, a)).ficha.cpf).toBe('52998224725');
    await expect(semAcesso('Bia', { cpf: '52998224725' })).rejects.toMatchObject({ code: 'cpf_repetido' });
    await expect(salvarFicha(db, dono, a, { cpf: '111.111.111-11' })).rejects.toThrow();
  });

  it('gerente vê a lista sem salário nem documentos e não abre a ficha', async () => {
    const id = await semAcesso('Ana', { salario: 150000, periodicidade: 'mensal', dias: [5] });
    const visto = (await listarFuncionarios(db, gerente)).find((f) => f.id === id);
    expect(visto).toBeDefined();
    expect(visto).not.toHaveProperty('pagamento');
    expect(visto).not.toHaveProperty('documentos');
    await expect(buscarFicha(db, gerente, id)).rejects.toMatchObject({ code: 'sem_permissao' });
    await expect(listarDocumentos(db, gerente, id)).rejects.toMatchObject({ code: 'sem_permissao' });
  });
});

describe('salário vira conta a pagar (FUN-002)', () => {
  const salarios = async (id: string) => (await listarContasPagar(db, dono, agora)).filter((c) => c.categoria === 'Funcionários' && c.fornecedor === 'Josefa' && id);

  it('gera de hoje ao fim do mês seguinte, com o valor cheio, sem repetir', async () => {
    const id = await semAcesso('Josefa', { salario: 160000, periodicidade: 'mensal', dias: [10] });
    const contas = await salarios(id);
    expect(contas.map((c) => [c.vencimento, c.valor, c.descricao])).toEqual([
      ['2026-12-10', 160000, 'Salário de dezembro'],
      ['2027-01-10', 160000, 'Salário de janeiro'],
    ]);
    expect(await gerarContasDeSalario(db, agora)).toBe(0);
  });

  it('mudar o salário refaz as futuras sem pagamento; a paga fica', async () => {
    const id = await semAcesso('Josefa', { salario: 80000, periodicidade: 'quinzenal', dias: [5, 20] });
    const primeira = (await salarios(id))[0]!;
    expect(primeira.vencimento).toBe('2026-12-05');
    const { id: conta } = (await db.insertInto('conta_financeira').values({ nome: 'Banco', tipo: 'banco', saldo_inicial_centavos: 1_000_000, saldo_inicial_em: '2026-12-01', criada_por: dono.id }).returning('id').executeTakeFirstOrThrow());
    await pagarContaPagar(db, dono, primeira.id, { chave: 'pagar-salario-1', valor: 80000, pagoEm: '2026-12-03', origem: 'conta', contaId: conta }, agora);

    await salvarFicha(db, dono, id, { salario: 90000, periodicidade: 'quinzenal', dias: [5, 20] }, agora);
    const depois = await salarios(id);
    expect(depois.find((c) => c.vencimento === '2026-12-05')?.valor).toBe(80000);
    expect(depois.filter((c) => c.vencimento > '2026-12-05').every((c) => c.valor === 90000)).toBe(true);
    expect(depois.filter((c) => c.vencimento === '2026-12-20')).toHaveLength(1);
  });

  it('desligar cancela as contas depois da data, sem pagamento', async () => {
    const id = await semAcesso('Josefa', { salario: 160000, periodicidade: 'mensal', dias: [10] });
    await desligarFuncionario(db, dono, id, { data: '2026-12-15', motivo: 'Pediu para sair' }, agora);
    expect((await salarios(id)).map((c) => c.vencimento)).toEqual(['2026-12-10']);
    expect((await listarFuncionarios(db, dono)).find((f) => f.id === id)).toMatchObject({ ativo: false, desligamento: '2026-12-15' });
    expect(await gerarContasDeSalario(db, agora)).toBe(0);
  });

  it('pagamento incompleto é recusado', async () => {
    await expect(semAcesso('Josefa', { salario: 160000 })).rejects.toThrow();
    await expect(semAcesso('Josefa', { salario: 80000, periodicidade: 'quinzenal', dias: [5] })).rejects.toThrow();
  });
});

describe('documentos (FUN-003)', () => {
  const pdf = Buffer.from('%PDF-1.4\n% teste\n').toString('base64');

  it('anexa PDF, abre com auditoria e arquiva', async () => {
    const id = await semAcesso();
    const { id: doc } = await anexarDocumento(db, dir, dono, id, { nome: 'RG', conteudo: pdf });
    expect(await listarDocumentos(db, dono, id)).toMatchObject([{ id: doc, nome: 'RG', tipo: 'application/pdf' }]);
    const aberto = await abrirDocumento(db, dir, dono, id, doc);
    expect(aberto.bytes.toString('latin1').startsWith('%PDF-')).toBe(true);
    const audit = await db.selectFrom('auditoria').select('acao').where('entidade_id', '=', doc).execute();
    expect(audit.map((a) => a.acao)).toEqual(expect.arrayContaining(['documento.anexar', 'documento.abrir']));
    await arquivarDocumento(db, dono, id, doc);
    expect(await listarDocumentos(db, dono, id)).toEqual([]);
  });

  it('recusa o que não é PDF nem foto, e o gerente não anexa', async () => {
    const id = await semAcesso();
    await expect(anexarDocumento(db, dir, dono, id, { nome: 'Script', conteudo: Buffer.from('#!/bin/sh').toString('base64') })).rejects.toMatchObject({ code: 'tipo_invalido' });
    await expect(anexarDocumento(db, dir, gerente, id, { nome: 'RG', conteudo: pdf })).rejects.toMatchObject({ code: 'sem_permissao' });
  });
});

describe('rota de documentos', () => {
  it('aceita arquivo maior que o limite padrão e devolve com o tipo certo', async () => {
    const app = buildApp({ db, acesso: acessoTeste, arquivosDir: dir });
    try {
      const { pessoa, pinInicial } = await criarPrimeiroProprietario(db, { nome: 'Dona' }).catch(async () => {
        // Já existe proprietário (Valdeci, do beforeEach): cria outro pelo cadastro.
        return criarPessoa(db, dono, { nome: 'Dona', cargo: 'Proprietária', perfil: 'proprietario' });
      });
      const s = await entrar(db, acessoTeste, pessoa.id, pinInicial);
      const sessao = await sessaoDoToken(db, s.token);
      await trocarPin(db, sessao!, pinInicial, '2580');
      const auth = { authorization: `Bearer ${s.token}` };
      const id = await semAcesso();
      // 1,5 MB: passa do limite padrão de 1 MB do servidor.
      const grande = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(1_500_000, 0x20)]).toString('base64');
      const r = await app.inject({ method: 'POST', url: `/funcionarios/${id}/documentos`, headers: auth, payload: { nome: 'Carteira de trabalho', conteudo: grande } });
      expect(r.statusCode).toBe(201);
      const aberto = await app.inject({ method: 'GET', url: `/funcionarios/${id}/documentos/${r.json().id}`, headers: auth });
      expect(aberto.statusCode).toBe(200);
      expect(aberto.headers['content-type']).toBe('application/pdf');
      expect(aberto.headers['cache-control']).toBe('no-store');
      expect(aberto.rawPayload.length).toBeGreaterThan(1_500_000);
    } finally {
      await app.close();
    }
  });
});

describe('pagar o salário com desconto (FUN-004)', () => {
  it('mostra o que deve, desconta parte, o resto fica para o próximo; desfazer devolve o saldo', async () => {
    const id = await semAcesso('Josefa', { salario: 160000, periodicidade: 'mensal', dias: [10] });
    const { id: banco } = await db.insertInto('conta_financeira').values({ nome: 'Banco', tipo: 'banco', saldo_inicial_centavos: 1_000_000, saldo_inicial_em: '2026-12-01', criada_por: dono.id }).returning('id').executeTakeFirstOrThrow();
    await adiantar(db, dono, { chave: 'adiant-1', pessoaId: id, valor: 30000, motivo: 'farmácia', origem: 'conta', contaId: banco }, agora);
    await adiantar(db, dono, { chave: 'adiant-2', pessoaId: id, valor: 20000, motivo: 'passagem', origem: 'conta', contaId: banco }, agora);
    const conta = (await listarContasPagar(db, dono, agora)).find((c) => c.funcionarioId === id)!;

    await expect(situacaoDoSalario(db, gerente, conta.id, agora)).rejects.toMatchObject({ code: 'sem_permissao' });
    const antes = await situacaoDoSalario(db, dono, conta.id, agora);
    expect(antes).toMatchObject({ funcionario: { nome: 'Josefa' }, devido: 50000 });
    expect(antes.debitos.map((d) => [d.motivo, d.emAberto])).toEqual([['farmácia', 30000], ['passagem', 20000]]);

    const pagar = (desconto: number, chave = 'salario-1') => pagarSalario(db, dono, conta.id, { chave, desconto, pagoEm: '2026-12-10', origem: 'conta', contaId: banco }, agora);
    await expect(pagar(50001)).rejects.toMatchObject({ code: 'desconto_maior_que_devido' });
    const depois = await pagar(30000);
    // Quitada: R$ 300 descontados (o adiantamento mais antigo) e R$ 1.300 saindo do banco; R$ 200 ficam para o próximo.
    expect(depois.conta).toMatchObject({ restante: 0, pago: 160000 });
    expect(depois.conta.pagamentos.map((p) => [p.origem, p.valor]).sort()).toEqual([['conta', 130000], ['desconto', 30000]]);
    expect(depois).toMatchObject({ devido: 20000 });
    expect(depois.debitos.map((d) => d.motivo)).toEqual(['passagem']);
    // A mesma chave não paga duas vezes.
    expect((await pagar(30000)).conta.pago).toBe(160000);
    await expect(pagar(0, 'salario-2')).rejects.toMatchObject({ code: 'ja_paga' });

    const desconto = depois.conta.pagamentos.find((p) => p.origem === 'desconto')!;
    await expect(desfazerPagamentoConta(db, gerente, desconto.id, 'engano', agora)).rejects.toMatchObject({ code: 'sem_permissao' });
    await desfazerPagamentoConta(db, dono, desconto.id, 'descontou errado', agora);
    expect(await situacaoDoSalario(db, dono, conta.id, agora)).toMatchObject({ devido: 50000, conta: { restante: 30000 } });
  });

  it('desconto do que deve inteiro com salário menor: não passa do salário; conta que não é de salário é recusada', async () => {
    const id = await semAcesso('Josefa', { salario: 10000, periodicidade: 'mensal', dias: [10] });
    const { id: banco } = await db.insertInto('conta_financeira').values({ nome: 'Banco', tipo: 'banco', saldo_inicial_centavos: 1_000_000, saldo_inicial_em: '2026-12-01', criada_por: dono.id }).returning('id').executeTakeFirstOrThrow();
    await adiantar(db, dono, { chave: 'adiant-3', pessoaId: id, valor: 30000, motivo: 'empréstimo', origem: 'conta', contaId: banco }, agora);
    const conta = (await listarContasPagar(db, dono, agora)).find((c) => c.funcionarioId === id)!;
    await expect(pagarSalario(db, dono, conta.id, { chave: 'salario-3', desconto: 20000, pagoEm: '2026-12-10', origem: 'caixa' }, agora)).rejects.toMatchObject({ code: 'desconto_maior_que_salario' });
    // Desconta o salário todo: nada sai do caixa (nem precisa estar aberto) e R$ 200 continuam devidos.
    const r = await pagarSalario(db, dono, conta.id, { chave: 'salario-4', desconto: 10000, pagoEm: '2026-12-10', origem: 'caixa' }, agora);
    expect(r).toMatchObject({ devido: 20000, conta: { restante: 0 } });
    expect(r.conta.pagamentos.map((p) => p.origem)).toEqual(['desconto']);
  });
});
