import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/index.ts';
import {
  ajustarSaldo,
  cancelarContaPagar,
  editarContaPagar,
  categoriasFinanceiro,
  criarContaFinanceira,
  definirBancoDaConta,
  criarContaPagar,
  desfazerPagamentoConta,
  informarSaldo,
  listarContasFinanceiras,
  listarContasPagar,
  listarContasReceber,
  pagarContaPagar,
  receberContaReceber,
  resumoDespesas,
  retiradaPessoal,
  transferir,
} from '../financeiro/financeiro.ts';
import { conciliar, definirTaxas, listarRecebiveis } from '../financeiro/maquininha.ts';
import { acertarAdiantamento, adiantar, repassarAoFuncionario, situacaoDosRepasses } from '../financeiro/repasses.ts';
import { converterEmFiado } from '../pagamentos/pagamentos.ts';
import { pagarSalario, situacaoDoSalario } from '../funcionarios/pagarSalario.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';

const idSchema = z.object({ id: z.uuid() });
const contaSchema = z.object({ tipo: z.enum(['comanda', 'pedido']), id: z.uuid() });

/** Financeiro (etapa 9a). Cada serviço confere a permissão e valida o corpo. */
export function rotasFinanceiro(app: FastifyInstance, db: Db): void {
  const auth = { preHandler: exigirSessao(db) };
  const ator = (request: Parameters<typeof sessaoDe>[0]) => sessaoDe(request).ator;
  const id = (request: { params: unknown }) => idSchema.parse(request.params).id;

  app.get('/financeiro/contas-financeiras', auth, async (request) => ({ contas: await listarContasFinanceiras(db, ator(request)) }));
  app.post('/financeiro/contas-financeiras', auth, async (request, reply) => reply.code(201).send(await criarContaFinanceira(db, ator(request), request.body as never)));
  app.put('/financeiro/contas-financeiras/:id/banco', auth, async (request, reply) => {
    await definirBancoDaConta(db, ator(request), id(request), request.body);
    return reply.code(204).send();
  });
  app.post('/financeiro/contas-financeiras/:id/saldo-informado', auth, async (request, reply) => {
    await informarSaldo(db, ator(request), id(request), z.object({ valor: z.number() }).parse(request.body).valor);
    return reply.code(204).send();
  });
  app.post('/financeiro/contas-financeiras/:id/ajustes', auth, async (request, reply) => {
    await ajustarSaldo(db, ator(request), id(request), request.body as never);
    return reply.code(204).send();
  });
  app.post('/financeiro/transferencias', auth, async (request, reply) => {
    await transferir(db, ator(request), request.body as never);
    return reply.code(204).send();
  });
  app.post('/financeiro/retiradas', auth, async (request, reply) => {
    await retiradaPessoal(db, ator(request), request.body as never);
    return reply.code(204).send();
  });

  app.get('/financeiro/contas-pagar', auth, async (request) => ({ contas: await listarContasPagar(db, ator(request)), categorias: await categoriasFinanceiro(db) }));
  app.post('/financeiro/contas-pagar', auth, async (request, reply) => reply.code(201).send({ contas: await criarContaPagar(db, ator(request), request.body as never) }));
  app.post('/financeiro/contas-pagar/:id/pagamentos', auth, async (request, reply) => reply.code(201).send(await pagarContaPagar(db, ator(request), id(request), request.body as never)));
  // FUN-004: pagar o salário descontando o que o funcionário deve.
  app.get('/financeiro/contas-pagar/:id/salario', auth, async (request) => situacaoDoSalario(db, ator(request), id(request)));
  app.post('/financeiro/contas-pagar/:id/salario', auth, async (request) => pagarSalario(db, ator(request), id(request), request.body as never));
  app.patch('/financeiro/contas-pagar/:id', auth, async (request) => editarContaPagar(db, ator(request), id(request), request.body as never));
  app.post('/financeiro/contas-pagar/:id/cancelar', auth, async (request, reply) => {
    await cancelarContaPagar(db, ator(request), id(request), z.object({ motivo: z.string() }).parse(request.body).motivo);
    return reply.code(204).send();
  });
  app.post('/financeiro/pagamentos-conta/:id/desfazer', auth, async (request) =>
    desfazerPagamentoConta(db, ator(request), id(request), z.object({ motivo: z.string() }).parse(request.body).motivo),
  );
  app.get('/financeiro/despesas', auth, async (request) => resumoDespesas(db, ator(request), z.object({ mes: z.string().regex(/^\d{4}-\d{2}$/) }).parse(request.query).mes));

  app.get('/financeiro/contas-receber', auth, async (request) => ({ contas: await listarContasReceber(db, ator(request)) }));
  app.post('/financeiro/contas-receber/:id/recebimentos', auth, async (request, reply) => {
    await receberContaReceber(db, ator(request), id(request), request.body as never);
    return reply.code(204).send();
  });
  app.post('/contas/:tipo/:id/fiado', auth, async (request) => converterEmFiado(db, ator(request), contaSchema.parse(request.params), request.body as never));

  app.get('/financeiro/maquininha', auth, async (request) => listarRecebiveis(db, ator(request)));
  app.post('/financeiro/maquininha/conciliacoes', auth, async (request, reply) => reply.code(201).send(await conciliar(db, ator(request), request.body as never)));
  app.put('/financeiro/maquininha/taxas', auth, async (request, reply) => {
    await definirTaxas(db, ator(request), request.body as never);
    return reply.code(204).send();
  });

  app.get('/financeiro/repasses', auth, async (request) => situacaoDosRepasses(db, ator(request)));
  app.post('/financeiro/repasses', auth, async (request, reply) => {
    await repassarAoFuncionario(db, ator(request), request.body as never);
    return reply.code(204).send();
  });
  app.post('/financeiro/adiantamentos', auth, async (request, reply) => {
    await adiantar(db, ator(request), request.body as never);
    return reply.code(204).send();
  });
  app.post('/financeiro/adiantamentos/acertos', auth, async (request, reply) => {
    await acertarAdiantamento(db, ator(request), request.body as never);
    return reply.code(204).send();
  });
}
