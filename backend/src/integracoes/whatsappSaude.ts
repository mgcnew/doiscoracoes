import { sql, type Kysely } from 'kysely';
import type { Database } from '../db/schema.ts';
import { normalizarTelefone, parametro } from '../pedidos/pedidos.ts';
import type { EstadoWhatsapp, Whatsapp } from './whatsapp.ts';

/**
 * INT-002 (decisão de 15/12/2026): cuidar do WhatsApp do restaurante no dia a dia.
 * - Vigia: desconectado por mais de 3 minutos avisa os proprietários (notificação e painel);
 *   quando volta, avisa de novo. Desconectar pela tela não dispara aviso.
 * - Resumo do dia em Configurações.
 * - "Parar": o contato deixa de receber mensagens automáticas; "voltar" desfaz.
 */

// ── Vigia da conexão ──────────────────────────────────────────────────────

const ESTADO = 'whatsapp_estado';
/** Reconexões rápidas do próprio WhatsApp são normais: só avisa se durar isso. */
const TOLERANCIA_MS = 3 * 60_000;

export interface EstadoGuardado {
  estado: EstadoWhatsapp;
  /** ISO: desde quando está neste estado. */
  desde: string;
  /** Os proprietários já foram avisados da queda (ou ela foi de propósito). */
  avisado: boolean;
  /** Desconectado pela tela, de propósito. */
  proposital?: boolean;
}

export const estadoGuardado = (db: Kysely<Database>) => parametro<EstadoGuardado | null>(db, ESTADO, null);

async function guardar(db: Kysely<Database>, e: EstadoGuardado) {
  await db
    .insertInto('parametro')
    .values({ chave: ESTADO, valor: JSON.stringify(e) })
    .onConflict((oc) => oc.column('chave').doUpdateSet({ valor: JSON.stringify(e), atualizado_em: new Date() }))
    .execute();
}

export type AvisoDeConexao = 'caiu' | 'voltou';

/**
 * Confere a conexão e decide se avisa. Sem o Evolution respondendo, conta como desconectado.
 * Antes da primeira conexão não há o que avisar.
 */
export async function vigiarWhatsapp(db: Kysely<Database>, wa: Pick<Whatsapp, 'estado'>, avisar: (a: AvisoDeConexao) => Promise<unknown>, agora = new Date()): Promise<AvisoDeConexao | null> {
  const atual: EstadoWhatsapp = await wa.estado().catch(() => 'desconectado' as const);
  const antes = await estadoGuardado(db);
  if (atual === 'conectado') {
    if (antes?.estado === 'conectado') return null;
    await guardar(db, { estado: 'conectado', desde: agora.toISOString(), avisado: false });
    // Só avisa a volta de uma queda que foi avisada (não a primeira conexão nem a de propósito).
    if (antes && antes.avisado && !antes.proposital) {
      await avisar('voltou');
      return 'voltou';
    }
    return null;
  }
  if (!antes) {
    // Ainda não conectou nenhuma vez: não é queda.
    await guardar(db, { estado: atual, desde: agora.toISOString(), avisado: true, proposital: true });
    return null;
  }
  if (antes.estado === 'conectado') {
    await guardar(db, { estado: atual, desde: agora.toISOString(), avisado: false });
    return null;
  }
  if (!antes.avisado && agora.getTime() - Date.parse(antes.desde) >= TOLERANCIA_MS) {
    await guardar(db, { ...antes, estado: atual, avisado: true });
    await avisar('caiu');
    return 'caiu';
  }
  if (antes.estado !== atual) await guardar(db, { ...antes, estado: atual });
  return null;
}

/** "Desconectar" pela tela: é de propósito, ninguém precisa ser avisado. */
export async function marcarDesconexaoProposital(db: Kysely<Database>, agora = new Date()): Promise<void> {
  await guardar(db, { estado: 'desconectado', desde: agora.toISOString(), avisado: true, proposital: true });
}

/** Para o painel: o WhatsApp caiu e os proprietários já foram avisados. */
export async function quedaAvisada(db: Kysely<Database>): Promise<EstadoGuardado | null> {
  const e = await estadoGuardado(db);
  return e && e.estado !== 'conectado' && e.avisado && !e.proposital ? e : null;
}

// ── "Parar" e "voltar" ────────────────────────────────────────────────────

/** O texto da mensagem recebida, nos formatos que o WhatsApp manda. */
export function textoRecebido(corpo: unknown): string {
  const m = (corpo as { data?: { message?: Record<string, unknown> } })?.data?.message;
  if (!m) return '';
  const ext = m.extendedTextMessage as { text?: unknown } | undefined;
  const t = typeof m.conversation === 'string' ? m.conversation : typeof ext?.text === 'string' ? ext.text : '';
  return t;
}

const sem = (t: string) =>
  t
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Só a palavra sozinha (ou quase): "parar", "Parar!", "sair", "stop". "Cancelar" fica de fora,
 * porque o cliente pode estar pedindo para cancelar o pedido.
 */
export function pedidoDoContato(texto: string): 'parar' | 'voltar' | null {
  const t = sem(texto);
  if (['parar', 'pare', 'para', 'sair', 'stop', 'nao quero mais receber', 'nao quero receber', 'parar mensagens', 'parar avisos'].includes(t)) return 'parar';
  if (['voltar', 'quero voltar', 'voltar a receber', 'quero receber'].includes(t)) return 'voltar';
  return null;
}

export const TEXTO_PARAR = 'Tudo bem! Você não vai mais receber nossas mensagens automáticas por aqui. Se mudar de ideia, é só mandar VOLTAR 😊';
export const TEXTO_VOLTAR = 'Que bom! Você voltou a receber os avisos dos seus pedidos por aqui 😊';

export async function bloquear(db: Kysely<Database>, contato: string, telefone: string | null): Promise<void> {
  await db.insertInto('whatsapp_bloqueio').values({ contato, telefone }).onConflict((oc) => oc.column('contato').doUpdateSet({ telefone })).execute();
}

export async function desbloquear(db: Kysely<Database>, contato: string, telefone: string | null): Promise<void> {
  let q = db.deleteFrom('whatsapp_bloqueio').where('contato', '=', contato);
  if (telefone) q = db.deleteFrom('whatsapp_bloqueio').where((eb) => eb.or([eb('contato', '=', contato), eb('telefone', '=', telefone)]));
  await q.execute();
}

/** O contato (ou o telefone dele) pediu para parar? */
export async function bloqueado(db: Kysely<Database>, contato: string | null, telefone: string | null | undefined): Promise<boolean> {
  const tel = normalizarTelefone(telefone);
  if (!contato && !tel) return false;
  const r = await db
    .selectFrom('whatsapp_bloqueio')
    .select('contato')
    .where((eb) => eb.or([...(contato ? [eb('contato', '=', contato)] : []), ...(tel ? [eb('telefone', '=', tel)] : [])]))
    .executeTakeFirst();
  return !!r;
}

// ── Resumo do dia ─────────────────────────────────────────────────────────

const inicioDoDia = sql<Date>`(date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')`;

export async function resumoDoWhatsapp(db: Kysely<Database>) {
  const [avisos, respostas, bloqueados, falhas, estado] = await Promise.all([
    db
      .selectFrom('notificacao')
      .select(['situacao', (eb) => eb.fn.countAll<string>().as('total')])
      .where('criada_em', '>=', inicioDoDia)
      .groupBy('situacao')
      .execute(),
    db
      .selectFrom('whatsapp_resposta')
      .select(['tipo', (eb) => eb.fn.countAll<string>().as('total')])
      .where('enviada_em', '>=', inicioDoDia)
      .groupBy('tipo')
      .execute(),
    db.selectFrom('whatsapp_bloqueio').select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow(),
    db
      .selectFrom('notificacao as n')
      .innerJoin('pedido as p', 'p.id', 'n.pedido_id')
      .select(['p.numero', 'n.evento', 'n.situacao', 'n.erro', 'n.atualizada_em'])
      .where('n.situacao', 'in', ['falhou', 'desligada'])
      .where('n.atualizada_em', '>=', sql<Date>`now() - interval '7 days'`)
      .orderBy('n.atualizada_em', 'desc')
      .limit(10)
      .execute(),
    estadoGuardado(db),
  ]);
  const n = (s: string) => Number(avisos.find((a) => a.situacao === s)?.total ?? 0);
  const r = (...tipos: string[]) => respostas.filter((x) => tipos.includes(x.tipo)).reduce((t, x) => t + Number(x.total), 0);
  return {
    hoje: {
      avisosEnviados: n('enviada'),
      avisosComFalha: n('falhou'),
      avisosNaFila: n('pendente'),
      avisosNaoEnviados: n('desligada'),
      respostas: r('saudacao', 'saudacao_pedido'),
      pediramParaParar: r('parar'),
    },
    bloqueados: Number(bloqueados.total),
    conexao: estado && estado.estado !== 'conectado' ? { estado: estado.estado, desde: estado.desde } : null,
    ultimasFalhas: falhas.map((f) => ({ numero: f.numero, evento: f.evento, situacao: f.situacao, erro: f.erro, quando: f.atualizada_em })),
  };
}
