import { z } from 'zod';
import type { Db } from '../db/index.ts';
import type { Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import { horaLocal } from '../catalogo/preco.ts';
import { diariaConfirmada, pendenciasDoEntregador, turnoOperacional } from '../entregas/pendencias.ts';
import { ErroDeRegra, semPermissao } from '../erros.ts';

const gestor = (a: Ator) => a.perfil === 'proprietario' || a.perfil === 'gerente';
const confirma = (a: Ator) => gestor(a) || a.perfil === 'caixa';
const chave = z.object({ pessoa: z.uuid(), data: z.iso.date(), turno: z.enum(['almoco', 'noite']) });
const funcao = z.string().trim().min(1).max(60);
const acao = z.discriminatedUnion('acao', [
  chave.extend({ acao: z.literal('planejar'), funcao, semanal: z.boolean() }),
  chave.extend({ acao: z.literal('restaurar') }),
  chave.extend({ acao: z.literal('falta') }),
  chave.extend({ acao: z.literal('presente'), funcao, substituto: z.uuid().optional() }),
]);
const conflito = (msg: string) => new ErroDeRegra('escala_conflito', msg, 409);
const dia = (data: string) => new Date(data + 'T12:00:00Z').getUTCDay();
const folga = (f: string) => ['Folga', 'Férias', 'Sem escala'].includes(f);

export async function lerEscala(db: Db, ator: Ator, entrada: unknown) {
  const { inicio } = z.object({ inicio: z.iso.date() }).parse(entrada);
  const datas = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(inicio + 'T00:00:00Z') + i * 86400000).toISOString().slice(0, 10));
  const fim = datas[6] ?? inicio;
  let q = db.selectFrom('pessoa').select(['id', 'nome', 'cargo', 'perfil', 'escala']).where('ativo', '=', true);
  if (!confirma(ator)) q = q.where('id', '=', ator.id);
  const pessoas = await q.orderBy('nome').execute();
  const ids = pessoas.map(p => p.id);
  const planos = ids.length ? await db.selectFrom('escala_trabalho').selectAll().where('pessoa_id', 'in', ids)
    .where('data', '<=', fim).where(eb => eb.or([eb('semanal', '=', true), eb('data', '>=', inicio)]))
    .orderBy('semanal').orderBy('data', 'desc').execute() : [];
  const registros = ids.length ? await db.selectFrom('presenca_turno').selectAll().where('pessoa_id', 'in', ids)
    .where('data', '>=', inicio).where('data', '<=', fim).execute() : [];
  return { hoje: horaLocal(new Date()).data, pessoas: pessoas.map(p => ({
    id: p.id, nome: p.nome, cargo: p.cargo, entrega: p.perfil === 'entregador' || !!p.escala,
    turnos: datas.flatMap(data => (['almoco', 'noite'] as const).map(turno => {
      const plano = planos.find(r => r.pessoa_id === p.id && r.turno === turno &&
        (r.semanal ? r.data <= data && dia(r.data) === dia(data) : r.data === data));
      const r = registros.find(x => x.pessoa_id === p.id && x.data === data && x.turno === turno);
      const outro = r?.substitui ?? registros.find(x => x.substitui === p.id && x.data === data && x.turno === turno)?.pessoa_id;
      return { data, turno, previsto: plano?.funcao ?? 'Sem escala', semanal: plano?.semanal,
        estado: r?.estado, realizado: r?.funcao, entrada: r?.entrada, outro: pessoas.find(x => x.id === outro)?.nome };
    })),
  })) };
}

export async function avisoEscala(db: Db, ator: Ator) {
  const { data, turno } = await turnoOperacional(db);
  const ativo = await db.selectFrom('escala_trabalho').select('data').where('pessoa_id', '=', ator.id).where('data', '<=', data).executeTakeFirst();
  if (!ativo) return { fora: false };
  const registro = await db.selectFrom('presenca_turno').select('estado').where('pessoa_id', '=', ator.id).where('data', '=', data).where('turno', '=', turno).executeTakeFirst();
  if (registro) return { fora: registro.estado !== 'presente' };
  const planos = await db.selectFrom('escala_trabalho').select(['funcao', 'data']).where('pessoa_id', '=', ator.id)
    .where('turno', '=', turno).where('data', '<=', data).where(eb => eb.or([eb('semanal', '=', true), eb('data', '=', data)]))
    .orderBy('semanal').orderBy('data', 'desc').execute();
  const plano = planos.find(x => dia(x.data) === dia(data));
  return { fora: !plano || folga(plano.funcao) };
}

export async function gravarEscala(db: Db, ator: Ator, entrada: unknown) {
  if (!confirma(ator)) throw semPermissao();
  const d = acao.parse(entrada);
  const { data, turno } = d;
  const plano = d.acao === 'planejar' || d.acao === 'restaurar';
  if (plano && !gestor(ator)) throw semPermissao();
  const hoje = horaLocal(new Date()).data;
  if (!plano && data > hoje) throw conflito('Não é possível confirmar um turno de um dia futuro.');
  if (plano && data < hoje) throw conflito('Escolha uma data de hoje em diante para planejar.');
  const substituto = d.acao === 'presente' ? d.substituto : undefined;
  if (substituto === d.pessoa) throw conflito('Escolha outra pessoa para substituir.');
  const ids = substituto ? [d.pessoa, substituto] : [d.pessoa];
  await db.transaction().execute(async trx => {
    const equipe = await trx.selectFrom('pessoa').select(['id', 'nome', 'perfil', 'escala']).where('id', 'in', ids)
      .where('ativo', '=', true).orderBy('id').forUpdate().execute();
    if (equipe.length !== ids.length) throw conflito('Funcionário inativo ou inexistente.');
    const p = equipe.find(x => x.id === (substituto ?? d.pessoa));
    if (!p) throw conflito('Funcionário não encontrado.');
    const existente = await trx.selectFrom('presenca_turno').select('estado').where('pessoa_id', 'in', ids)
      .where('data', '=', data).where('turno', '=', turno).executeTakeFirst();
    if (existente) throw conflito('Já existe uma presença, falta ou substituição nesse turno.');
    const slot = { pessoa_id: d.pessoa, data, turno };
    if (d.acao === 'planejar' || d.acao === 'restaurar') {
      if (d.acao === 'planejar' && d.funcao === 'Entregador' && p.perfil !== 'entregador' && !p.escala) throw conflito('Habilite a função de entregador antes de escalar.');
      await trx.deleteFrom('escala_trabalho').where('pessoa_id', '=', d.pessoa).where('data', '=', data)
        .where('turno', '=', turno).where('semanal', '=', false).execute();
      if (d.acao === 'planejar') {
        await trx.insertInto('escala_trabalho').values({ ...slot, semanal: d.semanal, funcao: d.funcao })
          .onConflict(c => c.columns(['pessoa_id', 'data', 'turno', 'semanal']).doUpdateSet({ funcao: d.funcao })).execute();
      }
    } else {
      const anterior = await trx.selectFrom('remuneracao_lancamento').select('id')
        .where('chave', 'in', ids.map(id => `diaria:${id}:${data}:${turno}`)).executeTakeFirst();
      if (anterior && (d.acao === 'falta' || substituto || d.funcao !== 'Entregador')) {
        throw conflito('Já há uma diária no acerto de entregas deste turno. Confira o acerto antes de alterar a presença.');
      }
      const registro = { ...slot, autor_id: ator.id, conta_id: null, substitui: null };
      if (d.acao === 'falta' || substituto) {
        await trx.insertInto('presenca_turno').values({ ...registro, estado: substituto ? 'substituido' : 'falta', funcao: '' }).execute();
      }
      if (d.acao === 'presente') {
        if (folga(d.funcao)) throw conflito('Escolha a função exercida.');
        const entrega = d.funcao === 'Entregador';
        if (entrega && p.perfil !== 'entregador' && !p.escala) throw conflito('Habilite a função de entregador no cadastro desta pessoa.');
        const f = await trx.selectFrom('funcionario_ficha').selectAll().where('pessoa_id', '=', p.id).executeTakeFirst();
        if ((f?.admissao && data < f.admissao) || (f?.desligamento && data > f.desligamento)) throw conflito('Data fora do vínculo do funcionário.');
        const valor = f?.periodicidade === 'diario' ? (turno === 'noite' ? f.diaria_noite_centavos ?? f.salario_centavos : f.salario_centavos) : null;
        let conta = null;
        if (valor && entrega && !anterior) {
          let periodo = await trx.selectFrom('periodo_entregador').select('id').where('entregador_id', '=', p.id)
            .where('encerrado_em', 'is', null).forUpdate().executeTakeFirst();
          if (!periodo) {
            if ((await pendenciasDoEntregador(trx, p.id)).length) throw conflito('Inicie o período em Entregas para conferir as pendências anteriores.');
            periodo = await trx.insertInto('periodo_entregador').values({ entregador_id: p.id, iniciado_por: ator.id }).returning('id').executeTakeFirstOrThrow();
          }
          await diariaConfirmada(trx, ator, p.id, periodo.id, data, turno, valor);
        } else if (valor && !entrega) {
          // Conta avulsa por turno. O agendamento de salário mensal não deve cancelá-la.
          conta = await trx.insertInto('conta_pagar').values({
            fornecedor: p.nome, categoria: 'Funcionários', valor_centavos: valor, vencimento: data,
            descricao: `Diária · ${d.funcao} · ${turno === 'noite' ? 'Noite' : 'Almoço'} · ${data.split('-').reverse().join('/')}`,
            grupo_id: crypto.randomUUID(), criada_por: ator.id,
          }).returning('id').executeTakeFirstOrThrow();
        }
        await trx.insertInto('presenca_turno').values({ ...registro, pessoa_id: p.id, estado: 'presente', funcao: d.funcao,
          substitui: substituto ? d.pessoa : null, conta_id: conta?.id ?? null }).execute();
      }
    }
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'escala.' + d.acao, entidade: 'pessoa', entidade_id: d.pessoa, depois: d });
  });
  return { ok: true };
}
