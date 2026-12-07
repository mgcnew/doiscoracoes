import type { Kysely } from 'kysely';
import { z } from 'zod';
import { temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import { horaLocal } from '../catalogo/preco.ts';
import type { Db } from '../db/index.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra, existe, naoEncontrado, semPermissao } from '../erros.ts';
import { carregarContasPagar, lancarPagamentoConta, type ContaPagar } from '../financeiro/financeiro.ts';

const reais = (c: number) => (c / 100).toFixed(2).replace('.', ',');

const exigirAcessoTotal = (ator: Ator) => {
  if (!temAcessoTotal(ator.perfil)) throw semPermissao('Só os proprietários pagam o salário com desconto');
};

/** Um adiantamento ou consumo que ainda não foi todo descontado. */
export interface Debito {
  id: string;
  tipo: 'adiantamento' | 'consumo';
  em: Date;
  motivo: string;
  /** C-Q14: o número do pedido de consumo. */
  pedido: number | null;
  valor: number;
  /** O que ainda falta descontar deste item. */
  emAberto: number;
}

export interface SituacaoDoSalario {
  conta: ContaPagar;
  funcionario: { id: string; nome: string };
  /** O que ele deve hoje (adiantamentos e consumos menos os acertos). */
  devido: number;
  /** Os itens em aberto, do mais antigo ao mais novo; os acertos abatem os mais antigos primeiro. */
  debitos: Debito[];
}

async function devidoDe(db: Kysely<Database>, pessoaId: string): Promise<{ devido: number; debitos: Debito[] }> {
  const linhas = await db
    .selectFrom('adiantamento as a')
    .leftJoin('pedido as p', 'p.id', 'a.pedido_id')
    .select(['a.id', 'a.tipo', 'a.lancado_em', 'a.motivo', 'a.valor_centavos', 'p.numero'])
    .where('a.pessoa_id', '=', pessoaId)
    .orderBy('a.lancado_em')
    .execute();
  let abatido = linhas.filter((l) => l.tipo === 'acerto').reduce((t, l) => t + l.valor_centavos, 0);
  const debitos: Debito[] = [];
  for (const l of linhas) {
    if (l.tipo === 'acerto') continue;
    const usado = Math.min(abatido, l.valor_centavos);
    abatido -= usado;
    if (l.valor_centavos > usado) debitos.push({ id: l.id, tipo: l.tipo, em: l.lancado_em, motivo: l.motivo, pedido: l.numero, valor: l.valor_centavos, emAberto: l.valor_centavos - usado });
  }
  return { devido: debitos.reduce((t, d) => t + d.emAberto, 0), debitos };
}

async function contaDeSalario(db: Kysely<Database>, contaPagarId: string, hoje: string) {
  const conta = (await carregarContasPagar(db, [contaPagarId], hoje))[0];
  if (!conta) throw naoEncontrado('Conta a pagar');
  if (!conta.funcionarioId) throw new ErroDeRegra('nao_e_salario', 'Esta conta não é de salário', 409);
  const f = await db.selectFrom('pessoa').select(['id', 'nome']).where('id', '=', conta.funcionarioId).executeTakeFirst();
  return { conta, funcionario: existe(f, 'Funcionário') };
}

/** FUN-004: o salário e o que o funcionário deve, para decidir o desconto. */
export async function situacaoDoSalario(db: Kysely<Database>, ator: Ator, contaPagarId: string, instante = new Date()): Promise<SituacaoDoSalario> {
  exigirAcessoTotal(ator);
  const { conta, funcionario } = await contaDeSalario(db, contaPagarId, horaLocal(instante).data);
  return { conta, funcionario, ...(await devidoDe(db, funcionario.id)) };
}

export const pagarSalarioSchema = z
  .object({
    chave: z.string().trim().min(8).max(100),
    /** Quanto descontar do que ele deve: tudo, parte ou nada (0). */
    desconto: z.number().int().min(0),
    pagoEm: z.iso.date(),
    origem: z.enum(['conta', 'caixa']),
    contaId: z.uuid().nullish(),
  })
  .refine((d) => d.origem === 'caixa' || d.contaId, { message: 'Escolha de qual conta saiu', path: ['contaId'] });

/**
 * FUN-004: paga o que falta do salário. O desconto (até o que ele deve e até o salário) abate o
 * devido sem dinheiro saindo; o resto sai do caixa ou da conta. O que não foi descontado continua
 * devido para o próximo pagamento.
 */
export async function pagarSalario(db: Db, ator: Ator, contaPagarId: string, entrada: z.input<typeof pagarSalarioSchema>, instante = new Date()): Promise<SituacaoDoSalario> {
  exigirAcessoTotal(ator);
  const d = pagarSalarioSchema.parse(entrada);
  const hoje = horaLocal(instante).data;
  await db.transaction().execute(async (trx) => {
    const c = await trx.selectFrom('conta_pagar').selectAll().where('id', '=', contaPagarId).forUpdate().executeTakeFirst();
    if (!c || c.cancelada_em) throw naoEncontrado('Conta a pagar');
    if (await trx.selectFrom('conta_pagar_pagamento').select('id').where('chave', 'in', [d.chave, `${d.chave}:desconto`]).executeTakeFirst()) return;
    const { conta, funcionario } = await contaDeSalario(trx, c.id, hoje);
    if (conta.restante <= 0) throw new ErroDeRegra('ja_paga', 'Este salário já foi pago', 409);
    // Trava o funcionário: dois pagamentos ao mesmo tempo não descontam a mesma dívida.
    await trx.selectFrom('pessoa').select('id').where('id', '=', funcionario.id).forUpdate().executeTakeFirst();
    const { devido } = await devidoDe(trx, funcionario.id);
    if (d.desconto > devido) throw new ErroDeRegra('desconto_maior_que_devido', devido ? `${funcionario.nome} deve ${reais(devido)}` : `${funcionario.nome} não deve nada`, 409);
    if (d.desconto > conta.restante) throw new ErroDeRegra('desconto_maior_que_salario', `O desconto passa do salário (${reais(conta.restante)})`, 409);

    if (d.desconto > 0) {
      const { id } = await trx
        .insertInto('conta_pagar_pagamento')
        .values({ chave: `${d.chave}:desconto`, conta_pagar_id: c.id, valor_centavos: d.desconto, pago_em: d.pagoEm, origem: 'desconto', conta_id: null, movimento_caixa_id: null, autor_id: ator.id })
        .returning('id')
        .executeTakeFirstOrThrow();
      const [a, m, dia] = c.vencimento.split('-');
      await trx
        .insertInto('adiantamento')
        .values({ chave: `salario:${id}`, pessoa_id: funcionario.id, tipo: 'acerto', valor_centavos: d.desconto, motivo: `Descontado no salário de ${dia}/${m}/${a}`, autor_id: ator.id, conta_pagar_pagamento_id: id })
        .execute();
      await registrarAuditoria(trx, { autor_id: ator.id, acao: 'salario.descontar', entidade: 'conta_pagar_pagamento', entidade_id: id, depois: { conta: c.id, funcionario: funcionario.id, desconto: d.desconto, devidoAntes: devido } });
    }
    const liquido = conta.restante - d.desconto;
    if (liquido > 0) await lancarPagamentoConta(trx, ator, c, { chave: d.chave, valor: liquido, pagoEm: d.pagoEm, origem: d.origem, contaId: d.contaId }, instante);
  });
  return situacaoDoSalario(db, ator, contaPagarId, instante);
}
