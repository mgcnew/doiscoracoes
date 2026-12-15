import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyServerOptions } from 'fastify';
import { z } from 'zod';
import type { Db } from './db/index.ts';
import type { ParametrosAcesso } from './acesso/sessao.ts';
import { rotasAcesso } from './routes/acesso.ts';
import { verAparelho } from './acesso/rede.ts';
import { rotasCaixa } from './routes/caixa.ts';
import { rotasPagamentos } from './routes/pagamentos.ts';
import { rotasEntregas } from './routes/entregas.ts';
import { rotasFinanceiro } from './routes/financeiro.ts';
import { rotasCompras } from './routes/compras.ts';
import { rotasCardapio } from './routes/cardapio.ts';
import { rotasMesas } from './routes/mesas.ts';
import { rotasIntegracoes } from './routes/integracoes.ts';
import { rotasRelatorios } from './routes/relatorios.ts';
import { rotasConfiguracoes } from './routes/configuracoes.ts';
import { rotasFuncionarios } from './routes/funcionarios.ts';
import { rotasFotos } from './routes/fotos.ts';
import { rotasBackup } from './routes/backup.ts';
import { backupAutomatico } from './backup/backup.ts';
import { gerarContasDeSalario } from './funcionarios/salarios.ts';
import { enviarAvisosPendentes } from './integracoes/eventos.ts';
import { enviarAvisoEquipe } from './integracoes/push.ts';
import { whatsappDoAmbiente } from './integracoes/whatsapp.ts';
import { vigiarWhatsapp } from './integracoes/whatsappSaude.ts';
import { ouvirPedidos } from './pedidos/avisos.ts';
import { rotasCatalogo } from './routes/catalogo.ts';
import { rotasPedidos } from './routes/pedidos.ts';
import { rotasPessoas } from './routes/pessoas.ts';
import { rotasSaude } from './routes/saude.ts';
import { rotasPush } from './routes/push.ts';

export interface AppDeps {
  db: Db;
  acesso: ParametrosAcesso;
  logger?: FastifyServerOptions['logger'];
  /** Atrás de proxy (VPS): o IP real vem de X-Forwarded-For (EST-10). */
  confiarProxy?: boolean;
  /** Pasta dos documentos anexados (FUN-003). */
  arquivosDir?: string;
  /** Tarefas periódicas (contas de salário). Ligadas no servidor; os testes chamam direto. */
  tarefas?: boolean;
}

/** Monta a API sem abrir porta; os testes usam `app.inject`. */
export function buildApp({ db, acesso, logger = false, confiarProxy = false, arquivosDir = 'arquivos', tarefas = false }: AppDeps) {
  const app = Fastify({
    logger,
    trustProxy: confiarProxy,
    genReqId: () => randomUUID(),
    requestIdHeader: false,
    // Os avisos ao vivo deixam conexões abertas; ao encerrar, fecha todas em vez de esperar.
    forceCloseConnections: true,
  });

  app.decorateRequest('sessao', null);

  // EST-10: o aparelho do restaurante se identifica em cada chamada e mantém o endereço da rede em dia.
  app.addHook('onRequest', async (request) => {
    const codigo = request.headers['x-aparelho'];
    if (typeof codigo === 'string' && codigo) await verAparelho(db, codigo, request.ip);
  });

  app.addHook('onSend', async (request, reply) => {
    reply.header('x-request-id', request.id);
  });

  app.setNotFoundHandler((_request, reply) => {
    reply.code(404).send({ erro: { codigo: 'nao_encontrado', mensagem: 'Rota não encontrada' } });
  });

  app.setErrorHandler((err: Error & { statusCode?: number; code?: string }, request, reply) => {
    if (err instanceof z.ZodError) {
      return reply.code(400).send({ erro: { codigo: 'dados_invalidos', mensagem: z.prettifyError(err) } });
    }
    const status = err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
    if (status >= 500) request.log.error({ err }, 'erro interno');
    // Erros internos não expõem detalhes; o request id liga a resposta ao log.
    const mensagem = status >= 500 ? 'Erro interno' : err.message;
    reply.code(status).send({ erro: { codigo: err.code ?? 'erro', mensagem } });
  });

  rotasSaude(app, db);
  rotasAcesso(app, db, acesso);
  rotasPessoas(app, db);
  rotasCatalogo(app, db);
  rotasPedidos(app, db);
  rotasCaixa(app, db);
  rotasPagamentos(app, db);
  rotasEntregas(app, db);
  rotasFinanceiro(app, db);
  rotasCompras(app, db);
  rotasCardapio(app, db);
  rotasMesas(app, db);
  rotasIntegracoes(app, db);
  rotasRelatorios(app, db);
  rotasConfiguracoes(app, db);
  rotasFuncionarios(app, db, arquivosDir);
  rotasFotos(app, db, arquivosDir);
  rotasBackup(app, db, arquivosDir);
  rotasPush(app, db);

  // D-13: toda mudança de pedido pode ter gerado aviso ao cliente; o envio é depois do commit.
  const pararAvisos = ouvirPedidos(() => void enviarAvisosPendentes(db).catch((e: unknown) => app.log.error(e, 'falha ao enviar avisos')));
  app.addHook('onClose', async () => pararAvisos());

  // FUN-002: contas de salário até o fim do mês seguinte, ao ligar e a cada 6 horas (idempotente).
  if (tarefas) {
    const salarios = () => void gerarContasDeSalario(db).catch((e: unknown) => app.log.error(e, 'falha ao gerar contas de salário'));
    app.addHook('onReady', async () => salarios());
    const timer = setInterval(salarios, 6 * 60 * 60 * 1000);
    timer.unref();
    app.addHook('onClose', async () => clearInterval(timer));
    // EST-07a: um backup por dia, de madrugada, guardando os 7 últimos; confere de hora em hora.
    const backup = () => void backupAutomatico(db, arquivosDir).catch((e: unknown) => app.log.error(e, 'falha no backup automático'));
    app.addHook('onReady', async () => backup());
    const timerBackup = setInterval(backup, 60 * 60 * 1000);
    timerBackup.unref();
    app.addHook('onClose', async () => clearInterval(timerBackup));
    // INT-002: confere a conexão do WhatsApp a cada minuto; caído por 3 minutos, avisa os proprietários.
    const wa = whatsappDoAmbiente();
    if (wa) {
      const vigiar = () => void vigiarWhatsapp(db, wa, (aviso) => enviarAvisoEquipe(db, { tipo: 'whatsapp', aviso })).catch((e: unknown) => app.log.error(e, 'falha ao vigiar o WhatsApp'));
      const timerWhatsapp = setInterval(vigiar, 60_000);
      timerWhatsapp.unref();
      app.addHook('onClose', async () => clearInterval(timerWhatsapp));
    }
  }
  return app;
}
