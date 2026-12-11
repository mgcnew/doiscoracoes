import type { Kysely } from 'kysely';
import { z } from 'zod';
import { pode, type Ator } from '../acesso/permissoes.ts';
import type { Database } from '../db/schema.ts';
import { semPermissao } from '../erros.ts';

/**
 * FID-001: fidelidade colecionável, sem prêmio por enquanto (decisões do proprietário em
 * 09/12/2026). Cada pedido concluído de pelo menos R$ 40 em produtos, em qualquer canal com o
 * telefone do cliente, vale um selo; o selo conta por 1 ano. Cada selo revela um adesivo
 * surpresa da coleção de 12 (sorteado pelo próprio pedido, sempre o mesmo para ele) e os
 * adesivos ganhos ficam no álbum. Troféus: Primeira fatia, Explorador, Meio a meio mestre e
 * Fiel da casa. Tudo calculado dos pedidos: nada a guardar, nada a fraudar pela tela.
 * FID-002: a coleção passa a 24, e cada data comemorativa tem um adesivo de edição limitada.
 * FID-004: o selo vale desde que o pedido é feito, para o cliente comemorar na hora; recusado ou
 * cancelado (ou com itens cancelados que o deixam abaixo de R$ 40) perde o selo e o que ele deu.
 */

export const ADESIVOS = [
  'forno', 'pizzaiolo', 'fatia-coracao', 'dois-coracoes', 'rolo-de-massa', 'manjericao', 'tomate', 'queijo', 'entregador', 'caixas', 'chapeu', 'pimenta',
  'azeitona', 'cogumelo', 'calabresa', 'pa-de-forno', 'refrigerante', 'cebola', 'oregano', 'cortador', 'pizza-inteira', 'farinha', 'azeite', 'campainha',
] as const;
export const DATAS = ['carnaval', 'pascoa', 'maes', 'namorados', 'junina', 'dia-da-pizza', 'pais', 'cliente', 'criancas', 'natal', 'reveillon'] as const;
export type IdData = (typeof DATAS)[number];
export const MINIMO_SELO_CENTAVOS = 4000;
export const VALIDADE_SELO_DIAS = 365;

const TROFEUS = [
  { id: 'primeira-fatia', meta: 1 },
  { id: 'explorador', meta: 5 },
  { id: 'meio-a-meio', meta: 5 },
  { id: 'fiel', meta: 4 },
] as const;

export interface Fidelidade {
  /** Selos que ainda valem (últimos 12 meses). */
  selos: number;
  /** Cada adesivo ganho, do mais novo ao mais antigo. */
  /** Cada adesivo ganho, do mais novo ao mais antigo; os das datas trazem o ano da edição. */
  adesivos: Array<{ id: (typeof ADESIVOS)[number] | IdData; pedido: number; em: string; ano?: number }>;
  /** Janela de cada data comemorativa: a de agora, ou a próxima (dias de São Paulo, AAAA-MM-DD). */
  datas: Array<{ id: IdData; de: string; ate: string }>;
  trofeus: Array<{ id: (typeof TROFEUS)[number]['id']; progresso: number; meta: number; conquistado: boolean }>;
}

/** O adesivo do pedido: sorteado pelo id, sempre o mesmo para o mesmo pedido. */
export function adesivoDoPedido(pedidoId: string): (typeof ADESIVOS)[number] {
  let h = 0;
  for (const c of pedidoId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return ADESIVOS[h % ADESIVOS.length] ?? 'forno';
}

/** Dia no horário de São Paulo, contado desde 01/01/1970 (sem horário de verão desde 2019). */
const diaSP = (d: Date) => Math.floor((d.getTime() - 3 * 3600_000) / 86_400_000);
const diaDe = (ano: number, mes: number, dia: number) => Date.UTC(ano, mes - 1, dia) / 86_400_000;
/** 0 = segunda ... 6 = domingo (01/01/1970 foi uma quinta). */
const diaDaSemana = (dia: number) => (((dia + 3) % 7) + 7) % 7;
const textoDoDia = (dia: number) => new Date(dia * 86_400_000).toISOString().slice(0, 10);

/** Domingo de Páscoa (algoritmo de Meeus). */
function pascoa(ano: number) {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((8 * b + 13) / 25)) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  return diaDe(ano, mes, ((h + l - 7 * m + 114) % 31) + 1);
}
const segundoDomingo = (ano: number, mes: number) => {
  const primeiro = diaDe(ano, mes, 1);
  return primeiro + ((6 - diaDaSemana(primeiro) + 7) % 7) + 7;
};

/**
 * FID-002: o dia de cada data e a semana (segunda a domingo) em que o adesivo dela sai. O
 * Carnaval vai de sábado a terça.
 */
function datasDoAno(ano: number): Array<{ id: IdData; dia: number; de: number; ate: number }> {
  const semana = (id: IdData, dia: number) => ({ id, dia, de: dia - diaDaSemana(dia), ate: dia - diaDaSemana(dia) + 6 });
  const terca = pascoa(ano) - 47;
  return [
    { id: 'carnaval', dia: terca, de: terca - 3, ate: terca },
    semana('pascoa', pascoa(ano)),
    semana('maes', segundoDomingo(ano, 5)),
    semana('namorados', diaDe(ano, 6, 12)),
    semana('junina', diaDe(ano, 6, 24)),
    semana('dia-da-pizza', diaDe(ano, 7, 10)),
    semana('pais', segundoDomingo(ano, 8)),
    semana('cliente', diaDe(ano, 9, 15)),
    semana('criancas', diaDe(ano, 10, 12)),
    semana('natal', diaDe(ano, 12, 25)),
    semana('reveillon', diaDe(ano, 12, 31)),
  ];
}

/**
 * A data comemorativa do dia, com o ano da edição (o Réveillon de 2026 vale até o domingo,
 * já em 2027). Se duas semanas se cruzam (Natal numa segunda), vale a data mais perto.
 */
export function dataComemorativa(dia: number): { id: IdData; ano: number } | null {
  const ano = new Date(dia * 86_400_000).getUTCFullYear();
  const perto = [...datasDoAno(ano - 1).map((d) => ({ ...d, ano: ano - 1 })), ...datasDoAno(ano).map((d) => ({ ...d, ano }))]
    .filter((d) => dia >= d.de && dia <= d.ate)
    .sort((a, b) => Math.abs(dia - a.dia) - Math.abs(dia - b.dia) || b.dia - a.dia)[0];
  return perto ? { id: perto.id, ano: perto.ano } : null;
}

/** A janela de agora ou a próxima de cada data, já sem os dias que ficaram com outra. */
export function proximasDatas(instante = new Date()): Fidelidade['datas'] {
  const hoje = diaSP(instante);
  const ano = new Date(hoje * 86_400_000).getUTCFullYear();
  return DATAS.map((id) => {
    for (const a of [ano - 1, ano, ano + 1]) {
      const d = datasDoAno(a).find((x) => x.id === id);
      if (!d) continue;
      const dias = Array.from({ length: d.ate - d.de + 1 }, (_, i) => d.de + i).filter((x) => dataComemorativa(x)?.id === id);
      const de = dias[0] ?? d.de;
      const ate = dias.at(-1) ?? d.ate;
      if (ate >= hoje) return { id, de: textoDoDia(de), ate: textoDoDia(ate) };
    }
    throw new Error('data sem janela');
  });
}

/** Semana (segunda a domingo) no horário de São Paulo. */
const semana = (d: Date) => Math.floor((d.getTime() - 3 * 3600_000 + 3 * 86_400_000) / (7 * 86_400_000));

/** Os pedidos que contam (FID-004): feitos e não recusados nem cancelados; `ate`, só os feitos até ali. */
export async function fidelidadeDoCliente(db: Kysely<Database>, clienteId: string, instante = new Date(), ate?: Date): Promise<Fidelidade> {
  const pedidos = await db
    .selectFrom('pedido')
    .select(['id', 'numero', 'criado_em'])
    .where('cliente_id', '=', clienteId)
    .where('etapa', 'not in', ['recusado', 'cancelado'])
    .$if(!!ate, (q) => q.where('criado_em', '<=', ate ?? instante))
    .orderBy('criado_em', 'desc')
    .execute();
  const itens = pedidos.length
    ? await db
        .selectFrom('pedido_item')
        .select(['pedido_id', 'quantidade', 'quantidade_cancelada', 'unitario_centavos', 'desconto_centavos', 'variacoes'])
        .where(
          'pedido_id',
          'in',
          pedidos.map((p) => p.id),
        )
        .execute()
    : [];
  const variacoes = [...new Set(itens.flatMap((i) => i.variacoes))];
  const pizzaDaVariacao = new Map(
    variacoes.length
      ? (
          await db
            .selectFrom('variacao')
            .innerJoin('produto', 'produto.id', 'variacao.produto_id')
            .select(['variacao.id', 'variacao.produto_id', 'produto.tipo'])
            .where('variacao.id', 'in', variacoes)
            .execute()
        ).map((v) => [v.id, v.tipo === 'pizza' ? v.produto_id : null] as const)
      : [],
  );

  const validos = itens.filter((i) => i.quantidade > i.quantidade_cancelada);
  const produtosDo = (id: string) => validos.filter((i) => i.pedido_id === id).reduce((t, i) => t + (i.quantidade - i.quantidade_cancelada) * (i.unitario_centavos - i.desconto_centavos), 0);
  const comSelo = pedidos.filter((p) => produtosDo(p.id) >= MINIMO_SELO_CENTAVOS);
  const desde = instante.getTime() - VALIDADE_SELO_DIAS * 86_400_000;

  const sabores = new Set(validos.flatMap((i) => i.variacoes.map((v) => pizzaDaVariacao.get(v)).filter((x): x is string => !!x)));
  const meioAMeio = validos.filter((i) => i.variacoes.length === 2).reduce((t, i) => t + i.quantidade - i.quantidade_cancelada, 0);
  // Fiel da casa: maior sequência de semanas seguidas com pedido.
  const semanas = [...new Set(pedidos.map((p) => semana(p.criado_em)))].sort((a, b) => a - b);
  let melhor = 0;
  let atual = 0;
  semanas.forEach((s, i) => {
    atual = i > 0 && s === (semanas[i - 1] ?? 0) + 1 ? atual + 1 : 1;
    melhor = Math.max(melhor, atual);
  });
  const valor: Record<(typeof TROFEUS)[number]['id'], number> = { 'primeira-fatia': pedidos.length, explorador: sabores.size, 'meio-a-meio': meioAMeio, fiel: melhor };

  // FID-002: o primeiro pedido com selo na semana da data ganha o adesivo dela; os demais, um comum.
  const edicoes = new Set<string>();
  const adesivos = comSelo
    .toReversed()
    .map((p): Fidelidade['adesivos'][number] => {
      const data = dataComemorativa(diaSP(p.criado_em));
      const edicao = data && `${data.id}-${data.ano}`;
      if (data && edicao && !edicoes.has(edicao)) {
        edicoes.add(edicao);
        return { id: data.id, ano: data.ano, pedido: p.numero, em: p.criado_em.toISOString() };
      }
      return { id: adesivoDoPedido(p.id), pedido: p.numero, em: p.criado_em.toISOString() };
    })
    .toReversed();

  return {
    selos: comSelo.filter((p) => p.criado_em.getTime() >= desde).length,
    adesivos,
    datas: proximasDatas(instante),
    trofeus: TROFEUS.map((t) => ({ id: t.id, meta: t.meta, progresso: Math.min(valor[t.id], t.meta), conquistado: valor[t.id] >= t.meta })),
  };
}

export interface ConquistasDoPedido {
  /** O adesivo que o pedido rendeu; null se não rendeu ou se perdeu. */
  adesivo: { id: Fidelidade['adesivos'][number]['id']; ano?: number } | null;
  /** Troféus que este pedido completou. */
  trofeus: Array<Fidelidade['trofeus'][number]['id']>;
}

/**
 * FID-004: o que o pedido rendeu ao cliente, para a tela do pedido comemorar na hora e avisar
 * quando perder. Só o deste pedido: o álbum inteiro continua só com pedido aceito (FID-003 c).
 */
export async function conquistasDoPedido(
  db: Kysely<Database>,
  p: { numero: number; etapa: string; cliente_id: string | null; criado_em: Date },
  instante = new Date(),
): Promise<ConquistasDoPedido | null> {
  if (!p.cliente_id) return null;
  if (p.etapa === 'recusado' || p.etapa === 'cancelado') return { adesivo: null, trofeus: [] };
  const [depois, antes] = await Promise.all([fidelidadeDoCliente(db, p.cliente_id, instante, p.criado_em), fidelidadeDoCliente(db, p.cliente_id, instante, new Date(p.criado_em.getTime() - 1))]);
  const a = depois.adesivos.find((x) => x.pedido === p.numero);
  const tinha = new Set(antes.trofeus.filter((t) => t.conquistado).map((t) => t.id));
  return {
    adesivo: a ? { id: a.id, ...(a.ano && { ano: a.ano }) } : null,
    trofeus: depois.trofeus.filter((t) => t.conquistado && !tinha.has(t.id)).map((t) => t.id),
  };
}

/**
 * Cardápio do cliente: só quem tem a chave de um pedido (guardada no celular que pediu) vê a
 * fidelidade daquele cliente. O cardápio continua sem mostrar nada pelo telefone (FIN-034).
 * FID-003: só pedido aceito pelo restaurante libera; esperando confirmação, recusado ou
 * cancelado não, para quem digitou o telefone de outra pessoa não ver o álbum dela.
 */
export async function fidelidadePelasChaves(db: Kysely<Database>, entrada: unknown, instante = new Date()): Promise<(Fidelidade & { nome: string }) | { nome: null }> {
  const { chaves } = z.object({ chaves: z.array(z.string().min(16).max(100)).min(1).max(30) }).parse(entrada);
  const p = await db
    .selectFrom('pedido')
    .innerJoin('cliente', 'cliente.id', 'pedido.cliente_id')
    .select(['cliente.id', 'cliente.nome'])
    .where('pedido.chave_publica', 'in', chaves)
    .where('pedido.etapa', 'not in', ['aguardando', 'recusado', 'cancelado'])
    .orderBy('pedido.criado_em', 'desc')
    .executeTakeFirst();
  if (!p) return { nome: null };
  return { nome: p.nome.trim().split(/\s+/)[0] ?? '', ...(await fidelidadeDoCliente(db, p.id, instante)) };
}

/** Equipe: na ficha do cliente. */
export async function fidelidadeNaFicha(db: Kysely<Database>, ator: Ator, clienteId: string): Promise<Fidelidade> {
  if (!(pode(ator, 'ped_criar') || pode(ator, 'cx_proprio'))) throw semPermissao();
  return fidelidadeDoCliente(db, clienteId);
}
