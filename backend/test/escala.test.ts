import { afterAll, it, expect } from 'vitest';
import { createDb } from '../src/db/index.ts';
import { entrar, sessaoDoToken } from '../src/acesso/sessao.ts';
import { acessoTeste, limparBanco, testDatabaseUrl } from './db.ts';
import { alterarPessoa, carregarAtor, criarPessoa, criarPrimeiroProprietario, pessoaNaSessao } from '../src/acesso/pessoas.ts';
import { disponiveisParaEntrega } from '../src/acesso/escala.ts';
import { definirHorarios } from '../src/cardapio/cardapio.ts';
import { minhasEntregas } from '../src/entregas/entregas.ts';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());

it('mantém o mesmo cadastro entre atendimento, entrega e os dois juntos', async () => {
  await limparBanco(db);
  const dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Dono' })).pessoa.id);
  const { pessoa: { id }, pinInicial } = await criarPessoa(db, dono, { nome: 'Kel', cargo: 'Garçom', perfil: 'atendente' });
  await definirHorarios(db, dono, { turnos: [
    { id: 'almoco', nome: 'Almoço', inicio: '11:00', fim: '15:00' },
    { id: 'noite', nome: 'Noite', inicio: '18:00', fim: '01:00' },
  ], dias: { '3': ['almoco', 'noite'] }, especiais: [] });
  const dia = new Date('2026-12-02T15:00Z');
  const noite = new Date('2026-12-03T03:10Z');
  await alterarPessoa(db, dono, id, { escala: { almoco: 'atendente', noite: 'entregador' } });
  const { token } = await entrar(db, acessoTeste, id, pinInicial, dia);
  expect((await sessaoDoToken(db, token, dia))?.ator.perfil).toBe('atendente');
  expect((await sessaoDoToken(db, token, new Date('2026-12-02T22:00Z')))?.ator.perfil).toBe('entregador');
  const garcom = await carregarAtor(db, id, dia);
  expect(garcom.permissoes.has('ped_criar')).toBe(true);
  await expect(minhasEntregas(db, garcom)).rejects.toThrow();
  expect(await disponiveisParaEntrega(db, dia)).toHaveLength(0);
  const moto = await carregarAtor(db, id, noite);
  expect(moto.permissoes.has('ped_criar')).toBe(false);
  expect(await pessoaNaSessao(db, id, noite)).toMatchObject({ id, perfil: 'entregador', telaInicial: null });
  expect(await disponiveisParaEntrega(db, noite)).toMatchObject([{ id }]);
  // Tolerância: 1 hora antes do turno e 2 horas depois (horário de Brasília, UTC−3).
  expect((await carregarAtor(db, id, new Date('2026-12-02T13:20Z'))).perfil).toBe('atendente'); // 10:20, almoço abre 11:00
  expect((await carregarAtor(db, id, new Date('2026-12-02T19:30Z'))).perfil).toBe('atendente'); // 16:30, almoço fechou 15:00
  expect((await carregarAtor(db, id, new Date('2026-12-02T20:30Z'))).perfil).toBe('entregador'); // 17:30, noite abre 18:00
  expect((await carregarAtor(db, id, new Date('2026-12-03T05:00Z'))).perfil).toBe('entregador'); // 02:00, noite fechou 01:00
  await expect(carregarAtor(db, id, new Date('2026-12-03T07:00Z'))).rejects.toMatchObject({ code: 'fora_da_escala' }); // 04:00
  await expect(carregarAtor(db, id, new Date('2026-12-02T12:00Z'))).rejects.toMatchObject({ code: 'fora_da_escala' }); // 09:00
  await alterarPessoa(db, dono, id, { escala: { almoco: 'ambos', noite: 'ambos' } });
  const ambos = await carregarAtor(db, id, dia);
  expect(ambos.permissoes.has('ped_criar')).toBe(true);
  expect(ambos.entregaSimultanea).toBe(true);
  await expect(minhasEntregas(db, ambos)).resolves.toBeDefined();
  await alterarPessoa(db, dono, id, { escala: null });
  expect(await disponiveisParaEntrega(db, noite)).toHaveLength(0);
});
