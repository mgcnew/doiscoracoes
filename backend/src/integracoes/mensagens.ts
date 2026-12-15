import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { Kysely } from 'kysely';
import type { Ator } from '../acesso/permissoes.ts';
import { temAcessoTotal } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra, semPermissao } from '../erros.ts';
import { parametro } from '../pedidos/pedidos.ts';

/**
 * INT-002 (decisão de 15/12/2026): mensagens do WhatsApp com jeito de gente. Cada situação tem
 * várias versões; o sistema sorteia uma a cada envio, sem repetir a última que o cliente recebeu.
 * Os proprietários editam a lista em Configurações → WhatsApp. Marcadores entre chaves, como
 * {nome}, são preenchidos na hora; versão que usa um dado que falta fica de fora do sorteio.
 */

export const TIPOS_MENSAGEM = ['saudacao', 'saudacao_pedido', 'confirmado', 'confirmado_fiel', 'alterado', 'pronto', 'saiu', 'recusado', 'cancelado'] as const;
export type TipoMensagem = (typeof TIPOS_MENSAGEM)[number];

export const MARCADORES = ['saudacao', 'nome', 'numero', 'link', 'entregador', 'motivo', 'situacao'] as const;
export type Marcador = (typeof MARCADORES)[number];

export const DESCRICAO_DOS_TIPOS: Record<TipoMensagem, { titulo: string; quando: string; marcadores: Marcador[] }> = {
  saudacao: { titulo: 'Resposta a quem escreve', quando: 'Cliente mandou mensagem e não tem pedido em andamento. Leva o link do cardápio.', marcadores: ['saudacao', 'nome', 'link'] },
  saudacao_pedido: { titulo: 'Resposta a quem tem pedido em andamento', quando: 'Cliente mandou mensagem com um pedido em andamento. Leva o link do pedido.', marcadores: ['saudacao', 'nome', 'numero', 'situacao', 'link'] },
  confirmado: { titulo: 'Pedido confirmado', quando: 'O restaurante confirmou o pedido.', marcadores: ['saudacao', 'nome', 'numero', 'link'] },
  confirmado_fiel: { titulo: 'Pedido confirmado (cliente de casa)', quando: 'Confirmado para quem já tem 3 pedidos entregues ou mais.', marcadores: ['saudacao', 'nome', 'numero', 'link'] },
  alterado: { titulo: 'Pedido alterado', quando: 'Itens do pedido foram mudados pela equipe.', marcadores: ['nome', 'numero', 'link'] },
  pronto: { titulo: 'Pronto para retirar', quando: 'Pedido de retirada ficou pronto.', marcadores: ['nome', 'numero', 'link'] },
  saiu: { titulo: 'Saiu para entrega', quando: 'O entregador saiu com o pedido. Vai com a foto dele, quando há.', marcadores: ['nome', 'numero', 'entregador', 'link'] },
  recusado: { titulo: 'Pedido recusado', quando: 'O restaurante não aceitou o pedido.', marcadores: ['nome', 'numero', 'motivo'] },
  cancelado: { titulo: 'Pedido cancelado', quando: 'O pedido foi cancelado depois de confirmado.', marcadores: ['nome', 'numero', 'motivo'] },
};

export const MENSAGENS_PADRAO: Record<TipoMensagem, string[]> = {
  saudacao: [
    '{saudacao}, {nome}! Tudo bem? 😊\nPra fazer seu pedido é só abrir nosso cardápio:\n{link}',
    'Oi, {nome}, {saudacao}! Que bom falar com você 😊\nNosso cardápio tá aqui, é só escolher e pedir:\n{link}',
    '{saudacao}, {nome}! Tá com fome? 😄\nDá uma olhada no cardápio e faz seu pedido por aqui:\n{link}',
    'Olá, {nome}! {saudacao}!\nPode pedir direto pelo nosso cardápio, é rapidinho:\n{link}',
    '{saudacao}, {nome}! Seja bem-vindo(a) 😊\nNosso cardápio completo, com preços e promoções, tá aqui:\n{link}',
    'Oi, {nome}! {saudacao}, tudo certo por aí?\nPra pedir, é só tocar no link do cardápio:\n{link}',
    '{saudacao}! Tudo bem? 😊\nPra fazer seu pedido é só abrir nosso cardápio:\n{link}',
    'Oi, {saudacao}! Que bom te ver por aqui 😄\nNosso cardápio tá nesse link:\n{link}',
    '{saudacao}! Pode pedir direto pelo cardápio, é bem rapidinho:\n{link}',
    'Olá, {saudacao}! 😊 Já deu uma olhada no nosso cardápio de hoje?\n{link}',
  ],
  saudacao_pedido: [
    '{saudacao}, {nome}! Seu pedido nº {numero} {situacao} 😊\nDá pra acompanhar tudo por aqui:\n{link}',
    'Oi, {nome}, {saudacao}! Já estamos cuidando do seu pedido nº {numero}: ele {situacao}.\nAcompanhe aqui:\n{link}',
    '{saudacao}, {nome}! Fica tranquilo(a), seu pedido nº {numero} {situacao}.\nVocê pode ver cada passo nesse link:\n{link}',
    'Olá, {nome}! {saudacao}! Seu pedido nº {numero} {situacao} 😉\n{link}',
    '{saudacao}! Seu pedido nº {numero} {situacao} 😊\nAcompanhe por aqui:\n{link}',
    'Oi, {saudacao}! O pedido nº {numero} {situacao}. Dá pra acompanhar nesse link:\n{link}',
  ],
  confirmado: [
    'Oi, {nome}! Recebemos seu pedido nº {numero} e ele já foi pra cozinha 😊\nDá pra acompanhar por aqui:\n{link}',
    '{nome}, seu pedido tá confirmado! Já estamos preparando tudo com carinho ❤️\nAcompanhe aqui:\n{link}',
    'Pedido nº {numero} confirmado, {nome}! Agora é com a gente 🍕\n{link}',
    'Oba, {nome}! Seu pedido chegou certinho e já começamos a preparar 😄\nAcompanhe cada passo:\n{link}',
    '{saudacao}, {nome}! Confirmamos seu pedido nº {numero}. Logo, logo tá pronto!\n{link}',
    'Tudo certo, {nome}! Seu pedido nº {numero} foi confirmado e já tá sendo preparado 😊\nSe quiser acompanhar:\n{link}',
    '{nome}, recebemos seu pedido! Obrigado pela preferência ❤️ Já tá na cozinha.\n{link}',
    'Seu pedido nº {numero} tá confirmado, {nome}! A cozinha já tá trabalhando nele 👨‍🍳\n{link}',
    'Oi, {nome}! Passando pra avisar que seu pedido nº {numero} foi confirmado 😊\nAcompanhe por aqui:\n{link}',
    'Recebemos seu pedido nº {numero}! Já estamos preparando tudo com carinho ❤️\n{link}',
    'Pedido nº {numero} confirmado! Agora é só aguardar, que a gente cuida do resto 😊\n{link}',
  ],
  confirmado_fiel: [
    '{nome}, que bom te ver de novo por aqui! ❤️ Seu pedido nº {numero} já foi confirmado.\n{link}',
    'Oi, {nome}! Sempre uma alegria receber pedido seu 😊 O nº {numero} já tá na cozinha.\n{link}',
    '{saudacao}, {nome}! Cliente de casa é outra coisa ❤️ Pedido nº {numero} confirmado!\n{link}',
    'Olha você aí de novo, {nome}! 😄 Seu pedido nº {numero} já tá sendo preparado.\n{link}',
    '{nome}, obrigado por voltar mais uma vez! ❤️ Seu pedido nº {numero} tá confirmado.\nAcompanhe aqui:\n{link}',
    'Oba, {nome}! Já sabemos que você tem bom gosto 😄 Pedido nº {numero} confirmado e indo pra cozinha.\n{link}',
    'Que bom te ver de novo por aqui! ❤️ Seu pedido nº {numero} já foi confirmado e tá indo pra cozinha.\n{link}',
    'Sempre uma alegria receber pedido seu 😊 O nº {numero} já tá confirmado!\n{link}',
  ],
  alterado: [
    'Oi, {nome}! Fizemos uma mudança no seu pedido nº {numero}. Confere como ficou:\n{link}',
    '{nome}, seu pedido nº {numero} foi atualizado. Dá uma olhadinha:\n{link}',
    'Oi, {nome}! Passando pra avisar que ajustamos seu pedido nº {numero} 😊 Veja como ficou:\n{link}',
    '{nome}, o pedido nº {numero} teve uma alteração. Tá tudo aqui:\n{link}',
    'Seu pedido nº {numero} foi alterado. Confere como ficou:\n{link}',
  ],
  pronto: [
    '{nome}, seu pedido tá prontinho te esperando aqui! 😊',
    'Pode vir buscar, {nome}! Seu pedido nº {numero} já está pronto 🍕',
    'Oi, {nome}! Seu pedido nº {numero} acabou de ficar pronto. Te esperamos!',
    '{nome}, tá pronto! Pode passar aqui pra retirar seu pedido nº {numero} 😄',
    'Prontinho, {nome}! Seu pedido nº {numero} tá quentinho esperando você 😊',
    'Oi, {nome}! Seu pedido já pode ser retirado. Até já! 👋',
    'Seu pedido nº {numero} tá pronto pra retirar! Te esperamos 😊',
  ],
  saiu: [
    '{nome}, seu pedido acabou de sair! O {entregador} já está a caminho 🛵',
    'Tá chegando! O {entregador} saiu agora com o seu pedido, {nome}. Fica de olho no portão 😉',
    'Oi, {nome}! Seu pedido nº {numero} saiu pra entrega com o {entregador} 🛵\nAcompanhe aqui:\n{link}',
    '{nome}, o {entregador} já tá indo até você com seu pedido! Logo, logo chega 😊',
    'Saiu pra entrega, {nome}! O {entregador} tá levando seu pedido nº {numero} 🛵',
    'Oi, {nome}! Seu pedido saiu daqui agora mesmo, quentinho 🛵 Logo, logo tá aí!',
    '{nome}, seu pedido nº {numero} já tá a caminho! 🛵\n{link}',
    'Boa notícia, {nome}: seu pedido saiu pra entrega! 😄',
    'Seu pedido nº {numero} saiu pra entrega! Logo, logo chega aí 🛵',
  ],
  recusado: [
    '{nome}, infelizmente não vamos conseguir atender seu pedido agora 😔\nMotivo: {motivo}\nDesculpa mesmo, esperamos te ver em breve!',
    'Oi, {nome}. Sentimos muito, mas não deu pra aceitar seu pedido nº {numero} 😔\nMotivo: {motivo}\nConta com a gente numa próxima!',
    '{nome}, poxa, dessa vez não vamos conseguir 😔 Seu pedido nº {numero} não pôde ser aceito.\nMotivo: {motivo}\nDesculpa pelo transtorno!',
    'Oi, {nome}. Infelizmente precisamos recusar seu pedido nº {numero}.\nMotivo: {motivo}\nPedimos desculpas e esperamos te atender em breve 🙏',
    'Infelizmente não vamos conseguir atender seu pedido nº {numero} agora 😔\nMotivo: {motivo}\nDesculpa mesmo!',
  ],
  cancelado: [
    '{nome}, seu pedido nº {numero} foi cancelado.\nMotivo: {motivo}\nQualquer dúvida, é só chamar aqui 😊',
    'Oi, {nome}. Passando pra avisar que o pedido nº {numero} foi cancelado.\nMotivo: {motivo}\nSe precisar de algo, estamos por aqui!',
    '{nome}, o seu pedido nº {numero} foi cancelado 😔\nMotivo: {motivo}\nDesculpa por qualquer transtorno.',
    'Oi, {nome}. Seu pedido nº {numero} precisou ser cancelado.\nMotivo: {motivo}\nPode contar com a gente pra uma próxima ❤️',
    'Seu pedido nº {numero} foi cancelado.\nMotivo: {motivo}\nQualquer dúvida, é só chamar 😊',
  ],
};

const CHAVE = 'whatsapp_mensagens';

/** As listas em uso: as que os proprietários editaram e, no resto, as do sistema. */
export async function mensagensEmUso(db: Kysely<Database>): Promise<Record<TipoMensagem, string[]>> {
  const salvas = await parametro<Partial<Record<TipoMensagem, string[]>>>(db, CHAVE, {});
  return Object.fromEntries(TIPOS_MENSAGEM.map((t) => [t, salvas[t]?.length ? salvas[t] : MENSAGENS_PADRAO[t]])) as Record<TipoMensagem, string[]>;
}

const marcadoresDo = (modelo: string) => [...modelo.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? '');

/** Identifica a versão sorteada, para não repetir a mesma com o mesmo cliente. */
export const idDoModelo = (modelo: string) => createHash('sha256').update(modelo).digest('base64url').slice(0, 12);

export type Valores = Partial<Record<Marcador, string | null | undefined>>;

/**
 * Sorteia uma versão e preenche. Ficam no sorteio as versões com todos os dados disponíveis;
 * a versão usada da última vez com este cliente (`evitar`) sai, se houver outra.
 */
export function montarMensagem(modelos: string[], valores: Valores, evitar: string | null = null, sortear: () => number = Math.random): { texto: string; modelo: string } {
  const tem = (m: string) => !!valores[m as Marcador]?.trim();
  const completas = modelos.filter((m) => marcadoresDo(m).every(tem));
  let opcoes = completas.length ? completas : modelos;
  const semRepetir = opcoes.filter((m) => idDoModelo(m) !== evitar);
  if (semRepetir.length) opcoes = semRepetir;
  const escolhida = opcoes[Math.min(opcoes.length - 1, Math.floor(sortear() * opcoes.length))] ?? '';
  const texto = escolhida
    // "bom dia" no meio da frase; com maiúscula só quando abre a frase (abaixo).
    .replace(/\{(\w+)\}/g, (_, v: string) => (v === 'saudacao' ? valores.saudacao?.trim().toLowerCase() : valores[v as Marcador]?.trim()) ?? '')
    .replace(/(^|[.!?]\s+|\n)(bom dia|boa tarde|boa noite)/g, (_, antes: string, s: string) => antes + s.charAt(0).toUpperCase() + s.slice(1))
    // Sem o dado (só quando nenhuma versão completa existe): limpa vírgulas e linhas vazias.
    .replace(/,\s*([!?.,])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && l !== 'Motivo:')
    .join('\n');
  return { texto, modelo: idDoModelo(escolhida) };
}

/** Só a primeira palavra do nome, se parecer nome de gente, com a inicial maiúscula. */
export function primeiroNome(nome: unknown): string | null {
  if (typeof nome !== 'string') return null;
  const p = nome.trim().split(/\s+/)[0] ?? '';
  return /^[\p{L}][\p{L}'-]{1,19}$/u.test(p) ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : null;
}

// ── Edição em Configurações ────────────────────────────────────────────────

function exigirProprietario(ator: Ator) {
  if (!temAcessoTotal(ator.perfil)) throw semPermissao('Só os proprietários mudam as mensagens do WhatsApp');
}

export async function listaDeMensagens(db: Kysely<Database>, ator: Ator) {
  exigirProprietario(ator);
  const salvas = await parametro<Partial<Record<TipoMensagem, string[]>>>(db, CHAVE, {});
  return {
    tipos: TIPOS_MENSAGEM.map((t) => ({
      id: t,
      ...DESCRICAO_DOS_TIPOS[t],
      mensagens: salvas[t]?.length ? salvas[t] : MENSAGENS_PADRAO[t],
      padrao: !salvas[t]?.length,
    })),
  };
}

const edicaoSchema = z.object({
  tipo: z.enum(TIPOS_MENSAGEM),
  /** Vazio volta às mensagens do sistema. */
  mensagens: z.array(z.string().trim().min(1, 'Mensagem vazia').max(1000, 'Mensagem longa demais (até 1000 letras)')).max(40, 'Até 40 versões por situação'),
});

export async function definirMensagens(db: Db, ator: Ator, entrada: unknown): Promise<void> {
  exigirProprietario(ator);
  const { tipo, mensagens } = edicaoSchema.parse(entrada);
  const permitidos = new Set<string>(DESCRICAO_DOS_TIPOS[tipo].marcadores);
  for (const m of mensagens) {
    const errado = marcadoresDo(m).find((x) => !permitidos.has(x));
    if (errado) throw new ErroDeRegra('marcador_invalido', `{${errado}} não pode ser usado em "${DESCRICAO_DOS_TIPOS[tipo].titulo}"`, 422);
  }
  // A resposta a quem escreve existe para levar o link: sem ele, perde o sentido.
  if ((tipo === 'saudacao' || tipo === 'saudacao_pedido') && mensagens.length && !mensagens.some((m) => m.includes('{link}'))) {
    throw new ErroDeRegra('sem_link', 'Pelo menos uma versão precisa ter o {link}', 422);
  }
  const unicas = [...new Set(mensagens)];
  await db.transaction().execute(async (trx) => {
    const antes = await parametro<Partial<Record<TipoMensagem, string[]>>>(trx, CHAVE, {});
    // Lista vazia sai do parâmetro: o tipo volta aos textos do sistema.
    const depois = Object.fromEntries(Object.entries({ ...antes, [tipo]: unicas }).filter(([, l]) => l.length));
    await trx
      .insertInto('parametro')
      .values({ chave: CHAVE, valor: JSON.stringify(depois) })
      .onConflict((oc) => oc.column('chave').doUpdateSet({ valor: JSON.stringify(depois), atualizado_em: new Date() }))
      .execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'parametro.whatsapp_mensagens', entidade: 'parametro', entidade_id: `${CHAVE}.${tipo}`, antes: antes[tipo] ?? null, depois: unicas.length ? unicas : null });
  });
}
