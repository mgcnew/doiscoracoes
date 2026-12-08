import { sql, type Kysely } from 'kysely';
import type { Database, EventoAviso, TipoComanda } from '../db/schema.ts';
import { parametro } from '../pedidos/pedidos.ts';

/**
 * O que um evento do pedido dispara fora do sistema: a comanda impressa na Celark do caixa
 * (INT-003) e o aviso ao cliente pelo WhatsApp (INT-002). Os dois entram na transação da operação
 * como fila; a impressão é feita pela tela de impressão do caixa e o envio, depois do commit.
 */

export interface ConteudoComanda {
  numero: number;
  onde: string;
  cliente: string | null;
  hora: string;
  itens: Array<{ quantidade: number; descricao: string; observacao: string | null; /** Pré-conta: valor da linha, em centavos. */ total?: number }>;
  observacao: string | null;
  /** Cancelamento ou mudança de mesa: o que aconteceu. */
  aviso: string | null;
  /** MES-002: pré-conta da mesa, com produtos, serviço e total (centavos). */
  totais?: Array<{ rotulo: string; valor: number }>;
}

const hora = (d: Date) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(d).replace(':', 'h');

/**
 * Comanda para a cozinha. Sem `itens`, leva os itens ativos do pedido; com eles, só os do evento
 * (acréscimo, cancelamento).
 */
export async function registrarComanda(
  trx: Kysely<Database>,
  pedidoId: string,
  tipo: TipoComanda,
  extra: { itens?: ConteudoComanda['itens']; aviso?: string } = {},
  instante = new Date(),
): Promise<void> {
  const p = await trx.selectFrom('pedido').select(['numero', 'canal', 'mesa', 'cliente_nome', 'observacao']).where('id', '=', pedidoId).executeTakeFirstOrThrow();
  const itens =
    extra.itens ??
    (
      await trx
        .selectFrom('pedido_item')
        .select(['quantidade', 'quantidade_cancelada', 'descricao', 'observacao'])
        .where('pedido_id', '=', pedidoId)
        // Prato pesado já está servido, e o que não vai para a cozinha (PED-005, bebidas) fica de fora.
        .where('peso_gramas', 'is', null)
        .where('vai_cozinha', '=', true)
        .orderBy('ordem')
        .execute()
    )
      .filter((i) => i.quantidade > i.quantidade_cancelada)
      .map((i) => ({ quantidade: i.quantidade - i.quantidade_cancelada, descricao: i.descricao, observacao: i.observacao }));
  // Nada para a cozinha (só pratos pesados): nenhuma comanda sai.
  if (!itens.length) return;
  const onde = p.canal === 'salao' ? `Mesa ${p.mesa}` : p.canal === 'balcao' ? 'Balcão' : p.canal === 'retirada' ? 'Retirada' : 'Delivery';
  const conteudo: ConteudoComanda = { numero: p.numero, onde, cliente: p.cliente_nome, hora: hora(instante), itens, observacao: tipo === 'novo' ? p.observacao : null, aviso: extra.aviso ?? null };
  await trx.insertInto('impressao').values({ pedido_id: pedidoId, tipo, conteudo: JSON.stringify(conteudo) }).execute();
}

/** INT-002, D-13: só para quem aceitou no cardápio, com telefone, e se o aviso estiver ligado. */
export async function registrarAviso(trx: Kysely<Database>, pedidoId: string, evento: EventoAviso): Promise<void> {
  const p = await trx.selectFrom('pedido').select(['whatsapp_consentimento', 'cliente_telefone']).where('id', '=', pedidoId).executeTakeFirst();
  if (!p?.whatsapp_consentimento || !p.cliente_telefone) return;
  const ligados = await parametro<Partial<Record<EventoAviso, boolean>>>(trx, 'whatsapp_avisos', {});
  if (!ligados[evento]) return;
  await trx
    .insertInto('notificacao')
    .values({ pedido_id: pedidoId, evento, telefone: p.cliente_telefone, situacao: 'pendente' })
    .onConflict((oc) => oc.columns(['pedido_id', 'evento']).where('evento', '<>', 'alterado').doNothing())
    .execute();
}

// ── WhatsApp ───────────────────────────────────────────────────────────────

/** Envia um modelo aprovado na Meta, com imagem no cabeçalho quando houver. Devolve o id da mensagem. */
export type EnviaWhatsapp = (telefone: string, modelo: string, parametros: string[], imagem?: string) => Promise<string>;

/**
 * WhatsApp Cloud API. Token e id do número ficam no ambiente do servidor (WHATSAPP_TOKEN,
 * WHATSAPP_NUMERO_ID). Os modelos se chamam `dc_<evento>` e precisam estar aprovados na Meta.
 */
export function whatsappCloud(token: string, numeroId: string, fetcher: typeof fetch = fetch): EnviaWhatsapp {
  return async (telefone, modelo, parametros, imagem) => {
    const res = await fetcher(`https://graph.facebook.com/v21.0/${numeroId}/messages`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: `55${telefone}`,
        type: 'template',
        template: {
          name: modelo,
          language: { code: 'pt_BR' },
          components: [
            // FOT-001: a foto do entregador no aviso de saída; o modelo precisa ter cabeçalho de imagem na Meta.
            ...(imagem ? [{ type: 'header', parameters: [{ type: 'image', image: { link: imagem } }] }] : []),
            { type: 'body', parameters: parametros.map((text) => ({ type: 'text', text })) },
          ],
        },
      }),
      signal: AbortSignal.timeout(8000),
    });
    const json = (await res.json().catch(() => ({}))) as { messages?: Array<{ id: string }>; error?: { message?: string } };
    if (!res.ok || !json.messages?.[0]) throw new Error(json.error?.message ?? `WhatsApp respondeu ${res.status}`);
    return json.messages[0].id;
  };
}

export function whatsappDoAmbiente(env: NodeJS.ProcessEnv = process.env): EnviaWhatsapp | null {
  return env.WHATSAPP_TOKEN && env.WHATSAPP_NUMERO_ID ? whatsappCloud(env.WHATSAPP_TOKEN, env.WHATSAPP_NUMERO_ID) : null;
}

const MAX_TENTATIVAS = 3;
let enviando = false;

/**
 * Envia os avisos pendentes (D-13: histórico e registro de falhas). Sem a integração ligada, o aviso
 * fica como "desligada"; falha conta tentativa e, na terceira, fica "falhou". Nunca derruba a operação.
 */
export async function enviarAvisosPendentes(db: Kysely<Database>, enviar: EnviaWhatsapp | null = whatsappDoAmbiente(), urlPublica = process.env.URL_PUBLICA): Promise<void> {
  if (enviando) return;
  enviando = true;
  try {
    const pendentes = await db
      .selectFrom('notificacao as n')
      .innerJoin('pedido as p', 'p.id', 'n.pedido_id')
      .leftJoin('pessoa as e', 'e.id', 'p.entregador_id')
      .select(['n.id', 'n.evento', 'n.telefone', 'n.tentativas', 'p.numero', 'p.motivo_recusa', 'p.motivo_cancelamento', 'e.foto as fotoEntregador'])
      .where('n.situacao', '=', 'pendente')
      .orderBy('n.criada_em')
      .limit(20)
      .execute();
    for (const n of pendentes) {
      if (!enviar) {
        await db.updateTable('notificacao').set({ situacao: 'desligada', erro: 'Integração com o WhatsApp desligada', atualizada_em: new Date() }).where('id', '=', n.id).execute();
        continue;
      }
      try {
        const extra = n.evento === 'recusado' ? (n.motivo_recusa ?? '') : n.evento === 'cancelado' ? (n.motivo_cancelamento ?? '') : '';
        // A Meta busca a imagem pela internet: só com o endereço público do servidor (URL_PUBLICA).
        const imagem = n.evento === 'saiu' && n.fotoEntregador && urlPublica ? `${urlPublica.replace(/\/$/, '')}/fotos/${n.fotoEntregador}` : undefined;
        const id = await enviar(n.telefone, `dc_${n.evento}`, [String(n.numero), ...(extra ? [extra] : [])], imagem);
        await db.updateTable('notificacao').set({ situacao: 'enviada', mensagem_id: id, tentativas: n.tentativas + 1, erro: null, atualizada_em: new Date() }).where('id', '=', n.id).execute();
      } catch (e) {
        const tentativas = n.tentativas + 1;
        await db
          .updateTable('notificacao')
          .set({ situacao: tentativas >= MAX_TENTATIVAS ? 'falhou' : 'pendente', tentativas, erro: e instanceof Error ? e.message : 'erro', atualizada_em: new Date() })
          .where('id', '=', n.id)
          .execute();
      }
    }
  } finally {
    enviando = false;
  }
}

// ── Fila de impressão ──────────────────────────────────────────────────────

export async function comandasPendentes(db: Kysely<Database>) {
  const linhas = await db.selectFrom('impressao').select(['id', 'tipo', 'conteudo', 'criada_em']).where('impressa_em', 'is', null).orderBy('criada_em').limit(30).execute();
  return linhas.map((l) => ({ id: l.id, tipo: l.tipo, conteudo: l.conteudo as ConteudoComanda, criadaEm: l.criada_em }));
}

/** Marca como impressa; devolve falso se outro computador já marcou (cada comanda sai uma vez). */
export async function marcarImpressa(db: Kysely<Database>, id: string, pessoaId: string): Promise<boolean> {
  const r = await db.updateTable('impressao').set({ impressa_em: sql`now()`, impressa_por: pessoaId }).where('id', '=', id).where('impressa_em', 'is', null).executeTakeFirst();
  return Number(r.numUpdatedRows) > 0;
}

export async function avisosDoPedido(db: Kysely<Database>, pedidoId: string) {
  return db.selectFrom('notificacao').select(['evento', 'situacao', 'erro', 'atualizada_em']).where('pedido_id', '=', pedidoId).orderBy('criada_em').execute();
}
