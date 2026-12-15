import { createHmac, timingSafeEqual } from 'node:crypto';
import { sql, type Kysely } from 'kysely';
import { situacaoDoHorario } from '../cardapio/horarios.ts';
import { horarios } from '../cardapio/cardapio.ts';
import { horaLocal } from '../catalogo/preco.ts';
import type { Database } from '../db/schema.ts';
import { normalizarTelefone } from '../pedidos/pedidos.ts';
import { mensagensEmUso, montarMensagem, primeiroNome } from './mensagens.ts';
import { bloqueado, bloquear, desbloquear, pedidoDoContato, TEXTO_PARAR, TEXTO_VOLTAR, textoRecebido } from './whatsappSaude.ts';

/**
 * INT-002 (decisão de 15/12/2026): o WhatsApp do restaurante, ligado pelo Evolution API, manda os
 * avisos do pedido e responde a quem escreve com a saudação e o link. O Evolution roda na VPS,
 * sem porta aberta; a API fala com ele pela rede interna do Docker.
 */

export type EstadoWhatsapp = 'conectado' | 'conectando' | 'desconectado';

export interface Whatsapp {
  /** `destino`: telefone (com DDD) ou o endereço do WhatsApp ("...@s.whatsapp.net"). Devolve o id da mensagem. */
  enviarTexto(destino: string, texto: string): Promise<string>;
  enviarImagem(destino: string, imagem: string, legenda: string): Promise<string>;
  estado(): Promise<EstadoWhatsapp>;
  /** Cria a instância se faltar, acerta o webhook e devolve o QR Code (imagem em data URL) quando falta ler. */
  conectar(webhook: { url: string; segredo: string }): Promise<{ estado: EstadoWhatsapp; qr: string | null }>;
  desconectar(): Promise<void>;
}

export interface ConfigEvolution {
  url: string;
  chave: string;
  instancia: string;
}

/** Telefone do sistema ("35998124470") vira o número internacional; o endereço do WhatsApp passa direto. */
const numero = (destino: string) => (destino.includes('@') ? destino : `55${normalizarTelefone(destino) ?? destino}`);

export function evolution(cfg: ConfigEvolution, fetcher: typeof fetch = fetch): Whatsapp {
  const base = cfg.url.replace(/\/$/, '');
  const inst = encodeURIComponent(cfg.instancia);
  async function chamar<T>(method: string, caminho: string, corpo?: unknown): Promise<T> {
    const res = await fetcher(`${base}${caminho}`, {
      method,
      headers: { apikey: cfg.chave, ...(corpo === undefined ? {} : { 'content-type': 'application/json' }) },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => ({}))) as T & { response?: { message?: unknown }; message?: unknown };
    if (!res.ok) {
      const msg = json.response?.message ?? json.message;
      throw new Error(`WhatsApp respondeu ${res.status}${msg ? `: ${JSON.stringify(msg)}` : ''}`);
    }
    return json;
  }
  const idDa = (r: { key?: { id?: string } }) => {
    if (!r.key?.id) throw new Error('WhatsApp não devolveu o id da mensagem');
    return r.key.id;
  };
  const estado = async (): Promise<EstadoWhatsapp> => {
    try {
      const r = await chamar<{ instance?: { state?: string } }>('GET', `/instance/connectionState/${inst}`);
      return r.instance?.state === 'open' ? 'conectado' : r.instance?.state === 'connecting' ? 'conectando' : 'desconectado';
    } catch (e) {
      // Instância ainda não criada: para a tela, só "desconectado".
      if (e instanceof Error && / 404/.test(e.message)) return 'desconectado';
      throw e;
    }
  };

  return {
    async enviarTexto(destino, texto) {
      return idDa(await chamar('POST', `/message/sendText/${inst}`, { number: numero(destino), text: texto, linkPreview: true }));
    },
    async enviarImagem(destino, imagem, legenda) {
      return idDa(await chamar('POST', `/message/sendMedia/${inst}`, { number: numero(destino), mediatype: 'image', media: imagem, caption: legenda }));
    },
    estado,
    async conectar({ url, segredo }) {
      const webhook = { enabled: true, url, headers: { 'x-segredo': segredo }, byEvents: false, base64: false, events: ['MESSAGES_UPSERT', 'CONNECTION_UPDATE'] };
      const existe = await chamar<Array<{ name?: string }>>('GET', `/instance/fetchInstances?instanceName=${inst}`).then(
        (l) => Array.isArray(l) && l.length > 0,
        () => false,
      );
      if (!existe) {
        // Sem histórico de conversas e sem grupos: o sistema só precisa das mensagens novas de clientes.
        await chamar('POST', '/instance/create', {
          instanceName: cfg.instancia,
          integration: 'WHATSAPP-BAILEYS',
          qrcode: true,
          groupsIgnore: true,
          syncFullHistory: false,
          readMessages: false,
          alwaysOnline: false,
          webhook,
        });
      } else {
        await chamar('POST', `/webhook/set/${inst}`, { webhook });
      }
      const agora = await estado();
      if (agora === 'conectado') return { estado: agora, qr: null };
      const r = await chamar<{ base64?: string }>('GET', `/instance/connect/${inst}`);
      return { estado: 'conectando', qr: r.base64 ?? null };
    },
    async desconectar() {
      await chamar('DELETE', `/instance/logout/${inst}`);
    },
  };
}

export function whatsappDoAmbiente(env: NodeJS.ProcessEnv = process.env): Whatsapp | null {
  return env.EVOLUTION_URL && env.EVOLUTION_CHAVE ? evolution({ url: env.EVOLUTION_URL, chave: env.EVOLUTION_CHAVE, instancia: env.EVOLUTION_INSTANCIA || 'doiscoracoes' }) : null;
}

/** Senha que o Evolution manda no cabeçalho do webhook; sai da chave dele, sem outra variável para guardar. */
export const segredoDoWebhook = (chave: string) => createHmac('sha256', chave).update('dc-webhook-whatsapp').digest('base64url');

export function webhookConfere(recebido: unknown, chave: string): boolean {
  if (typeof recebido !== 'string') return false;
  const a = Buffer.from(recebido);
  const b = Buffer.from(segredoDoWebhook(chave));
  return a.length === b.length && timingSafeEqual(a, b);
}

// ── Endereços do site ─────────────────────────────────────────────────────

export const linkDoCardapio = (site: string) => `${site.replace(/\/$/, '')}/cardapio`;
export const linkDoPedido = (site: string, chave: string) => `${linkDoCardapio(site)}?pedido=${encodeURIComponent(chave)}`;

// ── Resposta a quem escreve ───────────────────────────────────────────────

/** Bom dia das 5h ao meio-dia, boa tarde até as 18h, boa noite no resto, no horário de Brasília. */
export function saudacao(instante: Date): 'Bom dia' | 'Boa tarde' | 'Boa noite' {
  const h = Number(horaLocal(instante).hora.slice(0, 2));
  return h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite';
}

/** Uma saudação por contato a cada 12 horas (decisão de 15/12/2026). */
const INTERVALO_MS = 12 * 60 * 60 * 1000;

/** Completa "Seu pedido nº 1042 ..." nas respostas a quem tem pedido em andamento. */
const ETAPA_NA_MENSAGEM: Record<string, string> = {
  aguardando: 'está esperando a nossa confirmação',
  preparo: 'está em preparo',
  pronto: 'já está pronto',
  entrega: 'já saiu pra entrega',
};

interface MensagemRecebida {
  event?: unknown;
  data?: {
    key?: { remoteJid?: unknown; fromMe?: unknown };
    pushName?: unknown;
    messageType?: unknown;
  };
}

/** O que fazer com a mensagem que chegou pelo webhook. */
export type Decisao =
  | { acao: 'ignorar'; motivo: string }
  | { acao: 'responder'; destino: string; contato: string; texto: string; tipo: 'saudacao' | 'saudacao_pedido' | 'parar' | 'voltar' };

/**
 * Decide a resposta. Responde só a conversa individual, só dentro do horário de funcionamento e
 * no máximo uma vez a cada 12 horas por contato. Com pedido em andamento, manda o link dele.
 * Mensagem do próprio restaurante (alguém da equipe respondendo pelo celular) também conta como
 * conversa: o sistema não cumprimenta no meio de um atendimento.
 */
export async function decidirResposta(db: Kysely<Database>, corpo: unknown, site: string, agora = new Date(), sortear: () => number = Math.random): Promise<Decisao> {
  const m = corpo as MensagemRecebida;
  if (m?.event !== 'messages.upsert') return { acao: 'ignorar', motivo: 'outro evento' };
  const jid = m.data?.key?.remoteJid;
  if (typeof jid !== 'string' || !/@(s\.whatsapp\.net|lid)$/.test(jid)) return { acao: 'ignorar', motivo: 'grupo, status ou canal' };
  const contato = jid.replace(/[:@].*$/, '');
  const ehNumero = jid.endsWith('@s.whatsapp.net');

  if (m.data?.key?.fromMe === true) {
    await db
      .insertInto('whatsapp_saudacao')
      .values({ contato, respondida_em: agora })
      .onConflict((oc) => oc.column('contato').doUpdateSet({ respondida_em: agora }))
      .execute();
    return { acao: 'ignorar', motivo: 'mensagem do restaurante' };
  }
  if (m.data?.messageType === 'protocolMessage' || m.data?.messageType === 'reactionMessage') return { acao: 'ignorar', motivo: 'não é mensagem' };

  const telefone = ehNumero ? normalizarTelefone(contato) : null;
  // "Parar" e "voltar" valem a qualquer hora e sempre têm resposta, para o cliente saber que deu certo.
  const pedeContato = pedidoDoContato(textoRecebido(corpo));
  if (pedeContato === 'parar') {
    await bloquear(db, contato, telefone);
    return { acao: 'responder', destino: jid, contato, texto: TEXTO_PARAR, tipo: 'parar' };
  }
  if (pedeContato === 'voltar') {
    if (!(await bloqueado(db, contato, telefone))) return { acao: 'ignorar', motivo: 'não tinha pedido para parar' };
    await desbloquear(db, contato, telefone);
    return { acao: 'responder', destino: jid, contato, texto: TEXTO_VOLTAR, tipo: 'voltar' };
  }
  if (await bloqueado(db, contato, telefone)) return { acao: 'ignorar', motivo: 'pediu para não receber mensagens' };

  if (!situacaoDoHorario(await horarios(db), agora).aberto) return { acao: 'ignorar', motivo: 'fechado' };

  const anterior = await db.selectFrom('whatsapp_saudacao').select('modelo').where('contato', '=', contato).executeTakeFirst();
  // Reserva a vez antes de responder: duas mensagens seguidas não geram duas saudações.
  const limite = new Date(agora.getTime() - INTERVALO_MS);
  const vez = await db
    .insertInto('whatsapp_saudacao')
    .values({ contato, respondida_em: agora })
    .onConflict((oc) => oc.column('contato').doUpdateSet({ respondida_em: agora }).where('whatsapp_saudacao.respondida_em', '<', limite))
    .returning('contato')
    .executeTakeFirst();
  if (!vez) return { acao: 'ignorar', motivo: 'já respondido nas últimas 12 horas' };

  const pedido = telefone
    ? await db
        .selectFrom('pedido as p')
        .innerJoin('cliente as c', 'c.id', 'p.cliente_id')
        .select(['p.numero', 'p.etapa', 'p.chave_publica'])
        .where('c.telefone', '=', telefone)
        .where('p.chave_publica', 'is not', null)
        .where('p.etapa', 'in', ['aguardando', 'preparo', 'pronto', 'entrega'])
        .where('p.criado_em', '>', sql<Date>`${agora}::timestamptz - interval '1 day'`)
        .orderBy('p.criado_em', 'desc')
        .executeTakeFirst()
    : undefined;

  const listas = await mensagensEmUso(db);
  const comum = { saudacao: saudacao(agora), nome: primeiroNome(m.data?.pushName) };
  const { texto, modelo } = pedido?.chave_publica
    ? montarMensagem(
        listas.saudacao_pedido,
        { ...comum, numero: String(pedido.numero), situacao: ETAPA_NA_MENSAGEM[pedido.etapa] ?? 'está em andamento', link: linkDoPedido(site, pedido.chave_publica) },
        anterior?.modelo ?? null,
        sortear,
      )
    : montarMensagem(listas.saudacao, { ...comum, link: linkDoCardapio(site) }, anterior?.modelo ?? null, sortear);
  await db.updateTable('whatsapp_saudacao').set({ modelo }).where('contato', '=', contato).execute();
  return { acao: 'responder', destino: jid, contato, texto, tipo: pedido?.chave_publica ? 'saudacao_pedido' : 'saudacao' };
}

/** Recebe o webhook: decide e responde. Falha no envio devolve a vez, para a próxima mensagem tentar de novo. */
export async function responderMensagem(
  db: Kysely<Database>,
  wa: Pick<Whatsapp, 'enviarTexto'>,
  corpo: unknown,
  site: string,
  agora = new Date(),
  sortear: () => number = Math.random,
): Promise<Decisao> {
  const d = await decidirResposta(db, corpo, site, agora, sortear);
  if (d.acao !== 'responder') return d;
  try {
    await wa.enviarTexto(d.destino, d.texto);
  } catch (e) {
    await db.deleteFrom('whatsapp_saudacao').where('contato', '=', d.contato).where('respondida_em', '=', agora).execute();
    throw e;
  }
  await db.insertInto('whatsapp_resposta').values({ contato: d.contato, tipo: d.tipo, enviada_em: agora }).execute();
  return d;
}
