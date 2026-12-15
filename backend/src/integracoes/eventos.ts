import { sql, type Kysely } from 'kysely';
import type { Database, EventoAviso, TipoComanda } from '../db/schema.ts';
import { parametro } from '../pedidos/pedidos.ts';
import { mensagensEmUso, montarMensagem, primeiroNome, type TipoMensagem } from './mensagens.ts';
import { linkDoPedido, saudacao, whatsappDoAmbiente, type Whatsapp } from './whatsapp.ts';
import { bloqueado } from './whatsappSaude.ts';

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

/** Cliente de casa: 3 pedidos entregues ou mais antes deste. */
const PEDIDOS_DO_CLIENTE_FIEL = 3;

/** Monta o aviso com uma das versões da lista, sem repetir a última que este telefone recebeu. */
async function montarAviso(
  db: Kysely<Database>,
  listas: Record<TipoMensagem, string[]>,
  n: { id: string; evento: EventoAviso; telefone: string; numero: number; chave_publica: string | null; cliente_nome: string | null; cliente_id: string | null; motivo: string | null; entregador: string | null },
  site: string | undefined,
  sortear: () => number,
) {
  let tipo: TipoMensagem = n.evento;
  if (n.evento === 'confirmado' && n.cliente_id) {
    const { total } = await db
      .selectFrom('pedido')
      .select((eb) => eb.fn.countAll<string>().as('total'))
      .where('cliente_id', '=', n.cliente_id)
      .where('etapa', '=', 'concluido')
      .executeTakeFirstOrThrow();
    if (Number(total) >= PEDIDOS_DO_CLIENTE_FIEL) tipo = 'confirmado_fiel';
  }
  const ultima = await db
    .selectFrom('notificacao')
    .select('modelo')
    .where('telefone', '=', n.telefone)
    .where('evento', '=', n.evento)
    .where('modelo', 'is not', null)
    .where('id', '!=', n.id)
    .orderBy('atualizada_em', 'desc')
    .executeTakeFirst();
  return montarMensagem(
    listas[tipo],
    {
      saudacao: saudacao(new Date()),
      nome: primeiroNome(n.cliente_nome),
      numero: String(n.numero),
      motivo: n.motivo,
      entregador: n.entregador,
      link: site && n.chave_publica ? linkDoPedido(site, n.chave_publica) : null,
    },
    ultima?.modelo ?? null,
    sortear,
  );
}

const MAX_TENTATIVAS = 3;
let enviando = false;

/**
 * Envia os avisos pendentes (D-13: histórico e registro de falhas). Sem a integração ligada, o aviso
 * fica como "desligada"; falha conta tentativa e, na terceira, fica "falhou". Nunca derruba a operação.
 * `site`: endereço do site, para o link do pedido; `urlPublica`: da API, para a foto do entregador.
 */
export async function enviarAvisosPendentes(
  db: Kysely<Database>,
  wa: Pick<Whatsapp, 'enviarTexto' | 'enviarImagem'> | null = whatsappDoAmbiente(),
  site = process.env.URL_SITE,
  urlPublica = process.env.URL_PUBLICA,
  sortear: () => number = Math.random,
): Promise<void> {
  if (enviando) return;
  enviando = true;
  try {
    const pendentes = await db
      .selectFrom('notificacao as n')
      .innerJoin('pedido as p', 'p.id', 'n.pedido_id')
      .leftJoin('pessoa as e', 'e.id', 'p.entregador_id')
      .select([
        'n.id',
        'n.evento',
        'n.telefone',
        'n.tentativas',
        'p.numero',
        'p.chave_publica',
        'p.cliente_nome',
        'p.cliente_id',
        'p.motivo_recusa',
        'p.motivo_cancelamento',
        'e.foto as fotoEntregador',
        'e.nome as nomeEntregador',
        'e.apelido as apelidoEntregador',
      ])
      .where('n.situacao', '=', 'pendente')
      .orderBy('n.criada_em')
      .limit(20)
      .execute();
    const listas = pendentes.length && wa ? await mensagensEmUso(db) : null;
    for (const n of pendentes) {
      if (!wa || !listas) {
        await db.updateTable('notificacao').set({ situacao: 'desligada', erro: 'Integração com o WhatsApp desligada', atualizada_em: new Date() }).where('id', '=', n.id).execute();
        continue;
      }
      // "Parar": o cliente pediu para não receber mensagens automáticas.
      if (await bloqueado(db, null, n.telefone)) {
        await db.updateTable('notificacao').set({ situacao: 'desligada', erro: 'O cliente pediu para não receber mensagens', atualizada_em: new Date() }).where('id', '=', n.id).execute();
        continue;
      }
      try {
        const { texto, modelo } = await montarAviso(
          db,
          listas,
          {
            ...n,
            motivo: n.evento === 'recusado' ? n.motivo_recusa : n.evento === 'cancelado' ? n.motivo_cancelamento : null,
            entregador: n.apelidoEntregador ?? primeiroNome(n.nomeEntregador),
          },
          site,
          sortear,
        );
        // FOT-001: o WhatsApp busca a foto pela internet, só com o endereço público da API (URL_PUBLICA).
        const imagem = n.evento === 'saiu' && n.fotoEntregador && urlPublica ? `${urlPublica.replace(/\/$/, '')}/fotos/${n.fotoEntregador}` : undefined;
        // Se a foto não passar, o aviso vai só em texto: o cliente precisa saber que saiu.
        const id = imagem ? await wa.enviarImagem(n.telefone, imagem, texto).catch(() => wa.enviarTexto(n.telefone, texto)) : await wa.enviarTexto(n.telefone, texto);
        await db
          .updateTable('notificacao')
          .set({ situacao: 'enviada', mensagem_id: id, modelo, texto, tentativas: n.tentativas + 1, erro: null, atualizada_em: new Date() })
          .where('id', '=', n.id)
          .execute();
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
