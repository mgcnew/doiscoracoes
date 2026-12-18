import type { Kysely } from 'kysely';
import webpush from 'web-push';
import { z } from 'zod';
import { ErroDeRegra } from '../erros.ts';
import { carregarAtor } from '../acesso/pessoas.ts';
import { pode, temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import type { Db } from '../db/index.ts';
import type { Database } from '../db/schema.ts';

/**
 * AVI-001 (g): notificações do celular, que chegam mesmo com o aparelho bloqueado ou o sistema
 * fechado. Cada aparelho aceita as notificações e fica inscrito para a pessoa que estava no
 * sistema; os mesmos eventos dos avisos na tela (a) a (c), mais os chamados e pedidos do QR da
 * mesa (MES-001), chegam a quem o AVI-001 manda avisar. Sem as chaves VAPID, fica desligado.
 */

export interface Notificacao {
  titulo: string;
  texto: string;
  /** Para onde o toque leva. */
  url: string;
  /** O mesmo aviso no mesmo aparelho substitui o anterior, em vez de empilhar. */
  tag: string;
  /** Fixo: fica na tela do celular até a pessoa tocar (pedido novo, conta, chamado). */
  fixo: boolean;
  /** AVI-003: o tipo do aviso; com o celular bloqueado, o som é o do aparelho e muda a vibração. */
  som?: 'pedido' | 'conta' | 'garcom' | 'pronto';
}

/** Envia para uma inscrição. Erro com `statusCode` 404 ou 410: o aparelho saiu, a inscrição é apagada. */
export type EnviaPush = (inscricao: { endpoint: string; p256dh: string; auth: string }, conteudo: string) => Promise<void>;

let enviadorDeTeste: EnviaPush | null | undefined;
/** Só para os testes. */
export function definirEnviadorPush(e: EnviaPush | null | undefined): void {
  enviadorDeTeste = e;
}

export const chavePublicaPush = () => process.env.VAPID_PUBLICA || null;

function enviador(): EnviaPush | null {
  if (enviadorDeTeste !== undefined) return enviadorDeTeste;
  const publica = process.env.VAPID_PUBLICA;
  const privada = process.env.VAPID_PRIVADA;
  if (!publica || !privada) return null;
  webpush.setVapidDetails(process.env.VAPID_CONTATO || 'mailto:contato@restaurantepizzaria2coracoes.com', publica, privada);
  return async (i, conteudo) => {
    await webpush.sendNotification({ endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } }, conteudo, { TTL: 15 * 60, urgency: 'high' });
  };
}

// ── Inscrições ────────────────────────────────────────────────────────────

export const inscricaoSchema = z.object({
  endpoint: z.url().max(1000),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
  aparelho: z.string().trim().max(200).nullish(),
});

/** O aparelho passa a receber para esta pessoa (o mesmo aparelho com outra pessoa troca de dono). */
export async function inscrever(db: Db, ator: Ator, entrada: unknown): Promise<void> {
  const d = inscricaoSchema.parse(entrada);
  await db
    .insertInto('push_inscricao')
    .values({ pessoa_id: ator.id, endpoint: d.endpoint, p256dh: d.keys.p256dh, auth: d.keys.auth, aparelho: d.aparelho ?? null })
    .onConflict((oc) => oc.column('endpoint').doUpdateSet({ pessoa_id: ator.id, p256dh: d.keys.p256dh, auth: d.keys.auth, aparelho: d.aparelho ?? null }))
    .execute();
}

export async function desinscrever(db: Db, ator: Ator, endpoint: unknown): Promise<void> {
  await db.deleteFrom('push_inscricao').where('endpoint', '=', z.string().parse(endpoint)).where('pessoa_id', '=', ator.id).execute();
}

export async function quantasInscricoes(db: Kysely<Database>, ator: Ator): Promise<number> {
  const r = await db.selectFrom('push_inscricao').select((eb) => eb.fn.countAll<number>().as('n')).where('pessoa_id', '=', ator.id).executeTakeFirst();
  return Number(r?.n ?? 0);
}

// ── Para quem ─────────────────────────────────────────────────────────────

type Pessoa = Ator & { telaInicial: string | null };

/** Quem tem algum aparelho inscrito, com as permissões (só essas pessoas interessam). */
async function inscritos(db: Kysely<Database>): Promise<Pessoa[]> {
  const ids = await db
    .selectFrom('push_inscricao')
    .innerJoin('pessoa', 'pessoa.id', 'push_inscricao.pessoa_id')
    .select(['pessoa.id', 'pessoa.tela_inicial'])
    .where('pessoa.ativo', '=', true)
    .where('pessoa.acesso', '=', true)
    .distinct()
    .execute();
  const ativos = await Promise.all(ids.map(async p => {
    try {
      return { ...(await carregarAtor(db, p.id)), telaInicial: p.tela_inicial };
    } catch (e) {
      if (e instanceof ErroDeRegra && e.code === 'fora_da_escala') return null;
      throw e;
    }
  }));
  return ativos.filter(p => p !== null);
}

/** Garçom de salão: atendente com as Mesas como tela inicial (a padrão do atendente). */
const ehGarcom = (p: Pessoa) => p.perfil === 'atendente' && p.telaInicial !== 'pedidos';
const confirmaPedidos = (p: Pessoa) => pode(p, 'ped_criar') && p.perfil !== 'entregador' && !ehGarcom(p);
const ehCaixa = (p: Pessoa) => pode(p, 'cx_proprio');
const atendeMesa = (p: Pessoa) => pode(p, 'ped_criar') || pode(p, 'cx_proprio');

export type EventoAvisoEquipe =
  | { tipo: 'pedido_novo'; numero: number; onde: string; cliente: string | null }
  | { tipo: 'pronto'; numero: number; canal: string; mesa: number | null; criadoPor: string | null; itens: string }
  | { tipo: 'conta'; mesa: number; total: number; pedido: number | null }
  | { tipo: 'chamado'; mesa: number; chamado: 'garcom' | 'conta' }
  | { tipo: 'pedido_qr'; mesa: number; numero: number }
  /** INT-002: o WhatsApp do restaurante caiu ou voltou (só para os proprietários). */
  | { tipo: 'whatsapp'; aviso: 'caiu' | 'voltou' };

const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** AVI-001: para quem vai e o que diz cada evento. */
export function montarAviso(e: EventoAvisoEquipe): { para: (p: Pessoa) => boolean; n: Notificacao } {
  switch (e.tipo) {
    case 'pedido_novo':
      return {
        para: confirmaPedidos,
        n: { titulo: `Pedido novo #${e.numero} pelo cardápio`, texto: `${e.onde}${e.cliente ? `, ${e.cliente}` : ''}. Confirme ou recuse.`, url: `/pedidos?pedido=${e.numero}`, tag: `novo-${e.numero}`, fixo: true, som: 'pedido' },
      };
    case 'pronto':
      return {
        para: e.canal === 'salao' ? (p) => (e.criadoPor ? p.id === e.criadoPor : ehGarcom(p)) : ehCaixa,
        n: {
          titulo: e.canal === 'salao' ? `Mesa ${e.mesa}: pedido #${e.numero} pronto` : `Pedido #${e.numero} pronto`,
          texto: e.itens,
          url: e.canal === 'salao' && e.mesa != null ? `/mesas/${e.mesa}` : `/pedidos?pedido=${e.numero}`,
          tag: `pronto-${e.numero}`,
          fixo: false,
          som: 'pronto',
        },
      };
    case 'conta':
      return {
        para: ehCaixa,
        n: { titulo: `Mesa ${e.mesa} pediu a conta`, texto: `Total com serviço: ${reais(e.total)}.`, url: e.pedido ? `/pedidos/${e.pedido}/pagamento` : `/mesas/${e.mesa}`, tag: `conta-${e.mesa}`, fixo: true, som: 'conta' },
      };
    case 'chamado':
      return e.chamado === 'conta'
        ? { para: ehCaixa, n: { titulo: `Mesa ${e.mesa} pediu a conta pelo QR`, texto: 'Toque para ver a mesa.', url: `/mesas/${e.mesa}`, tag: `conta-${e.mesa}`, fixo: true, som: 'conta' } }
        : { para: atendeMesa, n: { titulo: `Mesa ${e.mesa} chamou o garçom`, texto: 'Pelo QR da mesa.', url: `/mesas/${e.mesa}`, tag: `chamado-${e.mesa}`, fixo: true, som: 'garcom' } };
    case 'pedido_qr':
      return { para: atendeMesa, n: { titulo: `Mesa ${e.mesa} pediu pelo QR`, texto: `Pedido #${e.numero}: confirme para ir à cozinha.`, url: `/mesas/${e.mesa}`, tag: `qr-${e.numero}`, fixo: true, som: 'pedido' } };
    case 'whatsapp':
      return {
        para: (p) => temAcessoTotal(p.perfil),
        n:
          e.aviso === 'caiu'
            ? { titulo: 'WhatsApp do restaurante desconectado', texto: 'Os clientes não estão recebendo os avisos. Toque para conectar de novo.', url: '/configuracoes?secao=whatsapp', tag: 'whatsapp', fixo: true }
            : { titulo: 'WhatsApp do restaurante conectado de novo', texto: 'Os avisos aos clientes voltaram a sair.', url: '/configuracoes?secao=whatsapp', tag: 'whatsapp', fixo: false },
      };
  }
}

/** Envia para os aparelhos de quem deve ser avisado. Nunca derruba a operação que disparou. */
export async function enviarAvisoEquipe(db: Kysely<Database>, evento: EventoAvisoEquipe): Promise<number> {
  const enviar = enviador();
  if (!enviar) return 0;
  const { para, n } = montarAviso(evento);
  const pessoas = (await inscritos(db)).filter(para).map((p) => p.id);
  if (!pessoas.length) return 0;
  return enviarPara(db, enviar, pessoas, n);
}

async function enviarPara(db: Kysely<Database>, enviar: EnviaPush, pessoas: string[], n: Notificacao): Promise<number> {
  const inscricoes = await db.selectFrom('push_inscricao').selectAll().where('pessoa_id', 'in', pessoas).execute();
  const conteudo = JSON.stringify(n);
  let enviados = 0;
  await Promise.all(
    inscricoes.map(async (i) => {
      try {
        await enviar(i, conteudo);
        enviados++;
        await db.updateTable('push_inscricao').set({ ultimo_envio_em: new Date() }).where('id', '=', i.id).execute();
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        // O navegador descartou a inscrição (desinstalou, limpou os dados): não adianta insistir.
        if (status === 404 || status === 410) await db.deleteFrom('push_inscricao').where('id', '=', i.id).execute();
      }
    }),
  );
  return enviados;
}

/** "Enviar um teste" na tela: só para os aparelhos da própria pessoa. */
export async function enviarTeste(db: Kysely<Database>, ator: Ator): Promise<number> {
  const enviar = enviador();
  if (!enviar) return 0;
  return enviarPara(db, enviar, [ator.id], { titulo: 'Dois Corações', texto: 'Notificações ligadas neste aparelho.', url: '/', tag: 'teste', fixo: false });
}

/** Disparo depois da operação, sem esperar e sem deixar o erro subir. */
export function avisarEquipe(db: Kysely<Database>, evento: EventoAvisoEquipe): void {
  void enviarAvisoEquipe(db, evento).catch(() => undefined);
}
