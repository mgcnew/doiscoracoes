import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { temAcessoTotal } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import { ErroDeRegra, semPermissao } from '../erros.ts';
import { avisosDoPedido, comandasPendentes, marcarImpressa } from '../integracoes/eventos.ts';
import { definirMensagens, listaDeMensagens } from '../integracoes/mensagens.ts';
import { enviarAvisoEquipe } from '../integracoes/push.ts';
import { marcarDesconexaoProposital, resumoDoWhatsapp, vigiarWhatsapp } from '../integracoes/whatsappSaude.ts';
import { responderMensagem, segredoDoWebhook, webhookConfere, whatsappDoAmbiente, type Whatsapp } from '../integracoes/whatsapp.ts';
import { calcularTaxaEntrega, cidadeAtendida, definirRegraDeEntrega, regraDeEntrega, rotaDoAmbiente } from '../integracoes/rota.ts';
import { buscaCep, type BuscaCep } from '../integracoes/cep.ts';
import { parametro } from '../pedidos/pedidos.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';

const idSchema = z.object({ id: z.uuid() });
const restauranteSchema = z.object({ nome: z.string().trim().min(1), cnpj: z.string().trim(), endereco: z.string().trim(), telefone: z.string().trim() });

/** Integrações (etapa 11b): taxa pela rota, fila de comandas da Celark, avisos e dados do cupom. */
export function rotasIntegracoes(
  app: FastifyInstance,
  db: Db,
  consultarCep: BuscaCep = buscaCep(),
  wa: Whatsapp | null = whatsappDoAmbiente(),
  env: NodeJS.ProcessEnv = process.env,
): void {
  const auth = { preHandler: exigirSessao(db) };
  const ator = (request: Parameters<typeof sessaoDe>[0]) => sessaoDe(request).ator;

  // Prévia da taxa: a mesma regra que o pedido usa ao ser criado.
  const taxaQuery = z.object({ endereco: z.string().trim().min(3).max(300), cidade: z.string().trim().max(80).optional() });
  app.get('/entregas/taxa', auth, async (request) => {
    const q = taxaQuery.parse(request.query);
    return calcularTaxaEntrega(db, q.endereco, rotaDoAmbiente(), q.cidade);
  });
  app.get('/publico/taxa', async (request) => {
    const q = taxaQuery.parse(request.query);
    const r = await calcularTaxaEntrega(db, q.endereco, rotaDoAmbiente(), q.cidade);
    // O cliente vê só a taxa ou que está fora da área; o motivo técnico fica com a equipe.
    if (r.tipo === 'fora_da_cidade') return { foraDaCidade: true };
    return r.tipo === 'rota' ? { taxa: r.taxa } : r.tipo === 'fora_da_area' ? { foraDaArea: true } : { taxa: await parametro(db, 'taxa_entrega_cardapio_centavos', 0) };
  });

  // CLI-004: endereço pelo CEP, e as cidades atendidas para o formulário já vir com a cidade.
  app.get('/publico/cep/:cep', async (request) => {
    const { cep } = z.object({ cep: z.string().regex(/^\d{5}-?\d{3}$/) }).parse(request.params);
    const achado = await consultarCep(cep).catch(() => {
      throw new ErroDeRegra('cep_indisponivel', 'A busca de CEP não respondeu agora. Preencha o endereço à mão.', 503);
    });
    if (!achado) throw new ErroDeRegra('cep_inexistente', 'CEP não encontrado. Confira ou preencha o endereço à mão.', 404);
    return { ...achado, atendida: cidadeAtendida(await regraDeEntrega(db), achado.cidade) };
  });
  app.get('/publico/cidades', async () => ({ cidades: (await regraDeEntrega(db)).cidades }));

  app.get('/configuracoes/integracoes', auth, async () => ({
    entrega: await regraDeEntrega(db),
    rotaLigada: !!rotaDoAmbiente(),
    whatsappLigado: !!wa,
    restaurante: await parametro(db, 'restaurante', { nome: '', cnpj: '', endereco: '', telefone: '' }),
  }));
  app.put('/configuracoes/entrega', auth, async (request) => definirRegraDeEntrega(db, ator(request), request.body as never));
  app.put('/configuracoes/restaurante', auth, async (request, reply) => {
    const a = ator(request);
    if (!temAcessoTotal(a.perfil)) throw semPermissao('Só os proprietários mudam os dados do restaurante');
    const d = restauranteSchema.parse(request.body);
    await db.transaction().execute(async (trx) => {
      const antes = await parametro(trx, 'restaurante', null);
      await trx
        .insertInto('parametro')
        .values({ chave: 'restaurante', valor: JSON.stringify(d) })
        .onConflict((oc) => oc.column('chave').doUpdateSet({ valor: JSON.stringify(d), atualizado_em: new Date() }))
        .execute();
      await registrarAuditoria(trx, { autor_id: a.id, acao: 'parametro.restaurante', entidade: 'parametro', entidade_id: 'restaurante', antes, depois: d });
    });
    return reply.code(204).send();
  });

  // INT-002: o WhatsApp do restaurante pelo Evolution. Conectar e desconectar, só os proprietários.
  const soProprietario = (request: Parameters<typeof sessaoDe>[0]) => {
    if (!temAcessoTotal(ator(request).perfil)) throw semPermissao('Só os proprietários conectam o WhatsApp do restaurante');
    if (!wa) throw new ErroDeRegra('whatsapp_desligado', 'O WhatsApp ainda não foi instalado no servidor', 409);
    return wa;
  };
  const indisponivel = (e: unknown): never => {
    app.log.error(e, 'falha ao falar com o WhatsApp');
    throw new ErroDeRegra('whatsapp_indisponivel', 'O serviço do WhatsApp não respondeu. Tente de novo em instantes.', 503);
  };
  app.get('/configuracoes/whatsapp', auth, async (request) => {
    if (!temAcessoTotal(ator(request).perfil)) throw semPermissao('Só os proprietários conectam o WhatsApp do restaurante');
    if (!wa) return { instalado: false, estado: 'desconectado' };
    return { instalado: true, estado: await wa.estado().catch(indisponivel) };
  });
  app.post('/configuracoes/whatsapp/conectar', auth, async (request) => {
    const w = soProprietario(request);
    const url = env.WHATSAPP_WEBHOOK_URL || 'http://api:3333/whatsapp/entrada';
    return w.conectar({ url, segredo: segredoDoWebhook(env.EVOLUTION_CHAVE ?? '') }).catch(indisponivel);
  });
  app.post('/configuracoes/whatsapp/desconectar', auth, async (request, reply) => {
    const a = ator(request);
    const w = soProprietario(request);
    await w.desconectar().catch(indisponivel);
    await marcarDesconexaoProposital(db);
    await registrarAuditoria(db, { autor_id: a.id, acao: 'whatsapp.desconectar', entidade: 'parametro', entidade_id: 'whatsapp' });
    return reply.code(204).send();
  });

  // Resumo do dia: avisos, respostas, quem pediu para parar e as últimas falhas.
  app.get('/configuracoes/whatsapp/resumo', auth, async (request) => {
    if (!temAcessoTotal(ator(request).perfil)) throw semPermissao('Só os proprietários veem o resumo do WhatsApp');
    return resumoDoWhatsapp(db);
  });

  // As versões de cada mensagem (sorteadas a cada envio), editáveis pelos proprietários.
  app.get('/configuracoes/whatsapp/mensagens', auth, async (request) => listaDeMensagens(db, ator(request)));
  app.put('/configuracoes/whatsapp/mensagens', auth, async (request, reply) => {
    await definirMensagens(db, ator(request), request.body);
    return reply.code(204).send();
  });

  // Mensagem que chegou ao WhatsApp do restaurante (webhook do Evolution). A senha vem no cabeçalho;
  // a resposta sai depois, para o Evolution não esperar o envio.
  app.post('/whatsapp/entrada', async (request, reply) => {
    if (!wa || !webhookConfere(request.headers['x-segredo'], env.EVOLUTION_CHAVE ?? '')) throw semPermissao('Webhook sem a senha certa');
    // O Evolution avisa quando a conexão muda: a vigia confere na hora, sem esperar a próxima volta.
    if ((request.body as { event?: unknown } | null)?.event === 'connection.update') {
      void vigiarWhatsapp(db, wa, (aviso) => enviarAvisoEquipe(db, { tipo: 'whatsapp', aviso })).catch((e: unknown) => app.log.error(e, 'falha ao vigiar o WhatsApp'));
      return reply.code(204).send();
    }
    const site = env.URL_SITE;
    if (site) {
      void responderMensagem(db, wa, request.body, site).catch((e: unknown) => app.log.error(e, 'falha ao responder no WhatsApp'));
    }
    return reply.code(204).send();
  });

  app.get('/impressoes/pendentes', auth, async () => ({ comandas: await comandasPendentes(db) }));
  app.post('/impressoes/:id/impressa', auth, async (request) => ({ primeira: await marcarImpressa(db, idSchema.parse(request.params).id, ator(request).id) }));
  app.get('/pedidos/:id/avisos', auth, async (request) => ({ avisos: await avisosDoPedido(db, idSchema.parse(request.params).id) }));
}
