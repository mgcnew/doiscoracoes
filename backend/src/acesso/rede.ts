import { createHash, randomBytes } from 'node:crypto';
import { BlockList, isIPv4, isIPv6 } from 'node:net';
import { z } from 'zod';
import type { Kysely } from 'kysely';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra, naoEncontrado, semPermissao } from '../erros.ts';
import { parametro } from '../pedidos/pedidos.ts';
import { pode, temAcessoTotal, type Ator } from './permissoes.ts';

/**
 * EST-10: sem "Entrar fora do restaurante", só se usa o sistema pela rede do restaurante.
 * A rede é reconhecida pelo endereço de internet com que os aparelhos do restaurante (o
 * computador do caixa) chegam ao servidor; eles mandam o próprio código em cada chamada,
 * e o endereço guardado acompanha a troca feita pela operadora.
 */

const EXIGIR = 'rede_restaurante_exigir';

export const foraDoRestaurante = () =>
  new ErroDeRegra('fora_do_restaurante', 'Você só pode usar o sistema conectado ao Wi-Fi do restaurante', 403);

/** "::ffff:189.1.2.3" (IPv4 dentro de IPv6) vira "189.1.2.3". */
export function normalizarIp(ip: string): string {
  const m = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  return m?.[1] ?? ip;
}

const hashCodigo = (codigo: string) => createHash('sha256').update(codigo).digest('base64url');

/** Endereços conhecidos do restaurante: o último IPv4 e o último IPv6 de cada aparelho ativo. */
async function enderecosDoRestaurante(db: Kysely<Database>) {
  return db.selectFrom('aparelho_restaurante').select(['ultimo_ipv4', 'ultimo_ipv6']).where('revogado_em', 'is', null).execute();
}

/**
 * O endereço é da rede do restaurante? IPv4: o mesmo endereço (a rede sai por um só).
 * IPv6: o mesmo bloco /64, porque cada aparelho da rede tem um endereço próprio dentro dele.
 */
export function mesmaRede(ip: string, conhecidos: Array<{ ultimo_ipv4: string | null; ultimo_ipv6: string | null }>): boolean {
  const lista = new BlockList();
  for (const c of conhecidos) {
    if (c.ultimo_ipv4) lista.addAddress(c.ultimo_ipv4, 'ipv4');
    if (c.ultimo_ipv6) lista.addSubnet(c.ultimo_ipv6, 64, 'ipv6');
  }
  const n = normalizarIp(ip);
  if (isIPv4(n)) return lista.check(n, 'ipv4');
  if (isIPv6(n)) return lista.check(n, 'ipv6');
  return false;
}

export async function exigeRede(db: Kysely<Database>): Promise<boolean> {
  return parametro(db, EXIGIR, false);
}

/** Vale a regra e o endereço está fora da rede do restaurante? */
export async function foraDaRede(db: Kysely<Database>, ip: string): Promise<boolean> {
  if (!(await exigeRede(db))) return false;
  return !mesmaRede(ip, await enderecosDoRestaurante(db));
}

/** Confere a cada chamada com sessão: quem não tem a permissão precisa estar na rede. */
export async function conferirRede(db: Kysely<Database>, ator: Ator, ip: string): Promise<void> {
  if (pode(ator, 'acesso_externo')) return;
  if (await foraDaRede(db, ip)) throw foraDoRestaurante();
}

/**
 * Aparelho do restaurante chamando o servidor: guarda o endereço atual. Código desconhecido ou
 * revogado é ignorado (a chamada segue e a regra decide sozinha).
 */
export async function verAparelho(db: Kysely<Database>, codigo: string, ip: string, agora = new Date()): Promise<void> {
  const a = await db
    .selectFrom('aparelho_restaurante')
    .select(['id', 'ultimo_ipv4', 'ultimo_ipv6', 'visto_em'])
    .where('codigo_hash', '=', hashCodigo(codigo))
    .where('revogado_em', 'is', null)
    .executeTakeFirst();
  if (!a) return;
  const n = normalizarIp(ip);
  const campo = isIPv4(n) ? 'ultimo_ipv4' : isIPv6(n) ? 'ultimo_ipv6' : null;
  if (!campo) return;
  // Sem gravar a cada chamada: só quando o endereço muda ou a cada 5 minutos.
  if (a[campo] === n && a.visto_em && agora.getTime() - a.visto_em.getTime() < 5 * 60_000) return;
  await db.updateTable('aparelho_restaurante').set({ [campo]: n, visto_em: agora }).where('id', '=', a.id).execute();
}

function exigirProprietario(ator: Ator) {
  if (!temAcessoTotal(ator.perfil)) throw semPermissao('Só os proprietários mudam o acesso pela rede do restaurante');
}

/** Situação para a tela de Configurações. */
export async function situacaoDaRede(db: Kysely<Database>, ator: Ator, ip: string) {
  exigirProprietario(ator);
  const aparelhos = await db
    .selectFrom('aparelho_restaurante as a')
    .innerJoin('pessoa', 'pessoa.id', 'a.criado_por')
    .select(['a.id', 'a.nome', 'a.ultimo_ipv4', 'a.ultimo_ipv6', 'a.visto_em', 'a.criado_em', 'pessoa.nome as criadoPor'])
    .where('a.revogado_em', 'is', null)
    .orderBy('a.criado_em')
    .execute();
  return {
    exigir: await exigeRede(db),
    // Quem está olhando a tela agora: ajuda a conferir antes de ligar a regra.
    esteEndereco: normalizarIp(ip),
    esteNaRede: mesmaRede(ip, aparelhos),
    aparelhos: aparelhos.map((a) => ({
      id: a.id,
      nome: a.nome,
      ipv4: a.ultimo_ipv4,
      ipv6: a.ultimo_ipv6,
      vistoEm: a.visto_em,
      criadoEm: a.criado_em,
      criadoPor: a.criadoPor,
    })),
  };
}

/**
 * Marca o aparelho de onde a chamada vem como do restaurante. Precisa ser feito lá, conectado
 * ao Wi-Fi: o endereço de agora vira o da rede. O código só aparece nesta resposta e fica no aparelho.
 */
export async function registrarAparelho(db: Db, ator: Ator, entrada: unknown, ip: string) {
  exigirProprietario(ator);
  const { nome } = z.object({ nome: z.string().trim().min(1).max(60) }).parse(entrada);
  const n = normalizarIp(ip);
  const codigo = randomBytes(24).toString('base64url');
  const id = await db.transaction().execute(async (trx) => {
    const a = await trx
      .insertInto('aparelho_restaurante')
      .values({
        nome,
        codigo_hash: hashCodigo(codigo),
        criado_por: ator.id,
        ultimo_ipv4: isIPv4(n) ? n : null,
        ultimo_ipv6: isIPv6(n) ? n : null,
        visto_em: new Date(),
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'rede.registrar_aparelho', entidade: 'aparelho_restaurante', entidade_id: a.id, depois: { nome, ip: n } });
    return a.id;
  });
  return { id, codigo };
}

export async function revogarAparelho(db: Db, ator: Ator, id: string): Promise<void> {
  exigirProprietario(ator);
  await db.transaction().execute(async (trx) => {
    const a = await trx.selectFrom('aparelho_restaurante').select(['nome']).where('id', '=', id).where('revogado_em', 'is', null).executeTakeFirst();
    if (!a) throw naoEncontrado('Aparelho');
    // Sem aparelho, a rede deixa de ser reconhecida: a regra não pode continuar ligada.
    const restantes = await trx.selectFrom('aparelho_restaurante').select('id').where('revogado_em', 'is', null).where('id', '!=', id).execute();
    if (!restantes.length && (await exigeRede(trx))) {
      throw new ErroDeRegra('ultimo_aparelho', 'Desligue a regra da rede antes de remover o último aparelho do restaurante', 409);
    }
    await trx.updateTable('aparelho_restaurante').set({ revogado_em: new Date() }).where('id', '=', id).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'rede.revogar_aparelho', entidade: 'aparelho_restaurante', entidade_id: id, antes: { nome: a.nome } });
  });
}

/** Liga ou desliga a regra. Só liga com um aparelho do restaurante e a partir da rede dele. */
export async function definirExigencia(db: Db, ator: Ator, entrada: unknown, ip: string): Promise<void> {
  exigirProprietario(ator);
  const { exigir } = z.object({ exigir: z.boolean() }).parse(entrada);
  await db.transaction().execute(async (trx) => {
    const antes = await exigeRede(trx);
    if (exigir) {
      const enderecos = await enderecosDoRestaurante(trx);
      if (!enderecos.length) throw new ErroDeRegra('sem_aparelho', 'Marque primeiro o computador do caixa como aparelho do restaurante', 409);
      // Evita ligar de casa e trancar a equipe do lado de fora com um endereço errado.
      if (!mesmaRede(ip, enderecos)) throw new ErroDeRegra('fora_da_rede', 'Ligue a regra conectado ao Wi-Fi do restaurante', 409);
    }
    await trx
      .insertInto('parametro')
      .values({ chave: EXIGIR, valor: JSON.stringify(exigir) })
      .onConflict((oc) => oc.column('chave').doUpdateSet({ valor: JSON.stringify(exigir), atualizado_em: new Date() }))
      .execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'parametro.rede_restaurante', entidade: 'parametro', entidade_id: EXIGIR, antes, depois: exigir });
  });
}
