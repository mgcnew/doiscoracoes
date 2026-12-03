import { z } from 'zod';

const schema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3333),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  // Acesso por PIN (D-11). Valores iniciais técnicos; ver Documento Mestre, seção 6.
  SESSAO_HORAS: z.coerce.number().positive().default(12),
  PIN_TENTATIVAS: z.coerce.number().int().min(1).default(5),
  PIN_BLOQUEIO_MINUTOS: z.coerce.number().positive().default(15),
  // EST-10: atrás do proxy HTTPS da VPS, o endereço de quem chama vem do cabeçalho do proxy.
  CONFIAR_PROXY: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  // FUN-003: pasta dos documentos anexados; entra no backup diário (EST-07).
  ARQUIVOS_DIR: z.string().default('arquivos'),
});

export type Config = z.infer<typeof schema>;

/** Lê e valida as variáveis de ambiente. Falha na partida, nunca no meio de uma operação. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = schema.safeParse(env);
  if (!result.success) {
    throw new Error(`Configuração inválida:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

export const parametrosAcesso = (c: Config) => ({
  sessaoHoras: c.SESSAO_HORAS,
  tentativas: c.PIN_TENTATIVAS,
  bloqueioMinutos: c.PIN_BLOQUEIO_MINUTOS,
});
