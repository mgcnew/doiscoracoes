import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { sql, type Kysely } from 'kysely';
import { Migrator } from 'kysely/migration';
import { temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import type { Database } from '../db/schema.ts';
import { migrations } from '../db/migrations/index.ts';
import { ErroDeRegra, semPermissao } from '../erros.ts';

/**
 * EST-07a: backup do sistema inteiro (banco, fotos e documentos) num arquivo só, compactado e
 * criptografado com senha (AES-256-GCM, chave pela senha com scrypt). Feito pelo próprio sistema,
 * sem pg_dump: funciona igual no computador, na VPS e nos testes.
 */

const MARCA = Buffer.from('DCBK1');
const PASTA_BACKUPS = 'backups';
const GUARDAR_AUTOMATICOS = 7;
const GUARDAR_ANTES_DE_RESTAURAR = 3;
const MIGRACOES = new Set(['kysely_migration', 'kysely_migration_lock']);

interface ConteudoBackup {
  formato: 1;
  criadoEm: string;
  /** Migrações aplicadas quando o backup foi feito: a versão da estrutura do banco. */
  migracoes: string[];
  tabelas: Record<string, unknown[]>;
  arquivos: Array<{ caminho: string; base64: string }>;
}

export function exigirProprietario(ator: Ator): void {
  if (!temAcessoTotal(ator.perfil)) throw semPermissao('Só os proprietários fazem backup e restauração');
}

const exigirSenha = (senha: unknown): string => {
  if (typeof senha !== 'string' || senha.length < 8) throw new ErroDeRegra('senha_curta', 'A senha do backup precisa de pelo menos 8 caracteres');
  return senha;
};

// ── Criptografia ───────────────────────────────────────────────────────────

export function cifrar(dados: Buffer, senha: string): Buffer {
  const sal = randomBytes(16);
  const iv = randomBytes(12);
  const chave = scryptSync(senha, sal, 32);
  const c = createCipheriv('aes-256-gcm', chave, iv);
  const corpo = Buffer.concat([c.update(dados), c.final()]);
  return Buffer.concat([MARCA, sal, iv, c.getAuthTag(), corpo]);
}

export function decifrar(arquivo: Buffer, senha: string): Buffer {
  if (!arquivo.subarray(0, MARCA.length).equals(MARCA)) throw new ErroDeRegra('backup_invalido', 'Este arquivo não é um backup do sistema', 422);
  const p = MARCA.length;
  const sal = arquivo.subarray(p, p + 16);
  const iv = arquivo.subarray(p + 16, p + 28);
  const tag = arquivo.subarray(p + 28, p + 44);
  const d = createDecipheriv('aes-256-gcm', scryptSync(senha, sal, 32), iv);
  d.setAuthTag(tag);
  try {
    return Buffer.concat([d.update(arquivo.subarray(p + 44)), d.final()]);
  } catch {
    throw new ErroDeRegra('senha_errada', 'Senha errada, ou o arquivo está danificado', 422);
  }
}

// ── Gerar ──────────────────────────────────────────────────────────────────

async function tabelas(db: Kysely<Database>): Promise<string[]> {
  const r = await sql<{ nome: string }>`select table_name as nome from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`.execute(db);
  return r.rows.map((x) => x.nome).filter((n) => !MIGRACOES.has(n));
}

async function arquivosDaPasta(raiz: string, pasta = raiz): Promise<Array<{ caminho: string; base64: string }>> {
  const itens = await readdir(pasta, { withFileTypes: true }).catch(() => []);
  const saida: Array<{ caminho: string; base64: string }> = [];
  for (const i of itens) {
    const cheio = join(pasta, i.name);
    // Os próprios backups e a chave do servidor não entram no backup.
    if (pasta === raiz && i.name === PASTA_BACKUPS) continue;
    if (i.isDirectory()) saida.push(...(await arquivosDaPasta(raiz, cheio)));
    else if (i.isFile()) saida.push({ caminho: relative(raiz, cheio), base64: (await readFile(cheio)).toString('base64') });
  }
  return saida;
}

/** O conteúdo do backup, compactado e ainda sem senha. */
export async function gerarBackup(db: Kysely<Database>, arquivosDir: string, instante = new Date()): Promise<Buffer> {
  const migracoes = (await sql<{ name: string }>`select name from kysely_migration order by name`.execute(db)).rows.map((r) => r.name);
  const conteudo: ConteudoBackup = { formato: 1, criadoEm: instante.toISOString(), migracoes, tabelas: {}, arquivos: await arquivosDaPasta(arquivosDir) };
  for (const t of await tabelas(db)) {
    const r = await sql<{ linhas: unknown[] }>`select coalesce(json_agg(t), '[]'::json) as linhas from ${sql.table(t)} t`.execute(db);
    conteudo.tabelas[t] = r.rows[0]?.linhas ?? [];
  }
  return gzipSync(Buffer.from(JSON.stringify(conteudo)));
}

/** Baixar agora (a): o backup do estado atual, com a senha de quem baixa. */
export async function baixarBackup(db: Db, ator: Ator, arquivosDir: string, senha: unknown): Promise<Buffer> {
  exigirProprietario(ator);
  const s = exigirSenha(senha);
  const arquivo = cifrar(await gerarBackup(db, arquivosDir), s);
  await registrarAuditoria(db, { autor_id: ator.id, acao: 'backup.baixar', entidade: 'backup', entidade_id: 'manual', depois: { tamanho: arquivo.length } });
  return arquivo;
}

// ── Conferir e restaurar ───────────────────────────────────────────────────

function ler(conteudoGz: Buffer): ConteudoBackup {
  let c: ConteudoBackup;
  try {
    c = JSON.parse(gunzipSync(conteudoGz).toString('utf8')) as ConteudoBackup;
  } catch {
    throw new ErroDeRegra('backup_invalido', 'Este arquivo não é um backup do sistema', 422);
  }
  if (c.formato !== 1 || !Array.isArray(c.migracoes) || typeof c.tabelas !== 'object') throw new ErroDeRegra('backup_invalido', 'Este arquivo não é um backup do sistema', 422);
  const conhecidas = new Set(Object.keys(migrations));
  if (c.migracoes.some((m) => !conhecidas.has(m))) {
    throw new ErroDeRegra('backup_mais_novo', 'Este backup é de uma versão mais nova do sistema. Atualize o sistema antes de restaurar.', 409);
  }
  return c;
}

/** O que o arquivo traz, para conferir antes de restaurar. */
export function resumoDoBackup(conteudoGz: Buffer) {
  const c = ler(conteudoGz);
  const n = (t: string) => c.tabelas[t]?.length ?? 0;
  return {
    criadoEm: c.criadoEm,
    versao: c.migracoes.at(-1) ?? '',
    pedidos: n('pedido'),
    produtos: n('produto'),
    clientes: n('cliente'),
    pessoas: n('pessoa'),
    arquivos: c.arquivos.length,
  };
}

const migrador = (db: Kysely<Database>) => new Migrator({ db, provider: { getMigrations: async () => migrations } });

async function aplicar(db: Kysely<Database>, arquivosDir: string, c: ConteudoBackup): Promise<void> {
  // 1. A estrutura na versão do backup, do zero.
  await sql`drop schema public cascade`.execute(db);
  await sql`create schema public`.execute(db);
  const ultima = c.migracoes.at(-1);
  if (ultima) {
    const r = await migrador(db).migrateTo(ultima);
    if (r.error) throw new Error('Falha ao recriar a estrutura do banco', { cause: r.error });
  }
  // 2. Os dados: as migrações gravam valores iniciais, então as tabelas são esvaziadas antes.
  const nomes = await tabelas(db);
  await db.transaction().execute(async (trx) => {
    // Na carga, sem gatilhos nem conferência de chaves estrangeiras: a ordem das tabelas não importa, e
    // a trava da auditoria (só inclusão) não barra esvaziar a estrutura que acabou de ser criada.
    await sql`set local session_replication_role = replica`.execute(trx);
    if (nomes.length) await sql`truncate ${sql.join(nomes.map((t) => sql.table(t)))} cascade`.execute(trx);
    for (const t of nomes) {
      const linhas = c.tabelas[t];
      if (!linhas?.length) continue;
      await sql`insert into ${sql.table(t)} overriding system value select * from json_populate_recordset(null::${sql.table(t)}, ${JSON.stringify(linhas)}::json)`.execute(trx);
    }
  });
  // 3. Os contadores automáticos continuam de onde o backup parou.
  const seqs = await sql<{ tabela: string; coluna: string; seq: string }>`
    select c.table_name as tabela, c.column_name as coluna, pg_get_serial_sequence(quote_ident(c.table_name), c.column_name) as seq
    from information_schema.columns c
    where c.table_schema = 'public' and pg_get_serial_sequence(quote_ident(c.table_name), c.column_name) is not null`.execute(db);
  for (const s of seqs.rows) {
    await sql`select setval(${s.seq}, coalesce((select max(${sql.ref(s.coluna)}) from ${sql.table(s.tabela)}), 0) + 1, false)`.execute(db);
  }
  // 4. Atualiza para a versão atual do sistema.
  const r = await migrador(db).migrateToLatest();
  if (r.error) throw new Error('Falha ao atualizar o banco restaurado', { cause: r.error });
  // 5. Fotos e documentos: os do backup no lugar dos atuais.
  for (const i of await readdir(arquivosDir).catch(() => [])) if (i !== PASTA_BACKUPS) await rm(join(arquivosDir, i), { recursive: true, force: true });
  for (const a of c.arquivos) {
    const destino = join(arquivosDir, a.caminho);
    if (relative(arquivosDir, destino).startsWith('..')) continue;
    await mkdir(dirname(destino), { recursive: true });
    await writeFile(destino, Buffer.from(a.base64, 'base64'));
  }
}

/**
 * Restaurar (c): guarda antes uma cópia do estado atual; se a restauração falhar no meio, volta
 * para ela. Depois, todos entram de novo (as sessões do backup não valem).
 */
export async function restaurarBackup(db: Db, ator: Ator, arquivosDir: string, conteudoGz: Buffer, confirmacao: unknown, instante = new Date()): Promise<void> {
  exigirProprietario(ator);
  if (confirmacao !== 'RESTAURAR') throw new ErroDeRegra('confirmacao', 'Digite RESTAURAR para confirmar');
  const c = ler(conteudoGz);
  const antes = await gerarBackup(db, arquivosDir, instante);
  await guardarNoServidor(arquivosDir, `antes-de-restaurar-${carimbo(instante)}`, antes);
  try {
    await aplicar(db, arquivosDir, c);
  } catch (e) {
    await aplicar(db, arquivosDir, ler(antes));
    throw new ErroDeRegra('restauracao_falhou', `A restauração falhou e o sistema voltou ao estado de antes (${e instanceof Error ? e.message : 'erro'})`, 500);
  }
  await sql`delete from sessao`.execute(db);
  await registrarAuditoria(db, { autor_id: null, acao: 'backup.restaurar', entidade: 'backup', entidade_id: c.criadoEm, motivo: `Restaurado por ${ator.id}`, depois: resumoDoBackup(conteudoGz) });
}

// ── No servidor: automáticos e cópias antes de restaurar ───────────────────

const carimbo = (d: Date) => d.toISOString().slice(0, 16).replace(/[:T]/g, '-');

/** Chave do servidor para os backups guardados nele (BACKUP_CHAVE, ou gerada uma vez na pasta). */
export async function chaveDoServidor(arquivosDir: string): Promise<string> {
  if (process.env.BACKUP_CHAVE) return process.env.BACKUP_CHAVE;
  const arquivo = join(arquivosDir, PASTA_BACKUPS, '.chave');
  const existente = await readFile(arquivo, 'utf8').catch(() => null);
  if (existente) return existente.trim();
  const nova = randomBytes(32).toString('hex');
  await mkdir(dirname(arquivo), { recursive: true });
  await writeFile(arquivo, nova, { mode: 0o600 });
  return nova;
}

async function guardarNoServidor(arquivosDir: string, nome: string, conteudoGz: Buffer): Promise<void> {
  const pasta = join(arquivosDir, PASTA_BACKUPS);
  await mkdir(pasta, { recursive: true });
  await writeFile(join(pasta, `${nome}.dcbackup`), cifrar(conteudoGz, await chaveDoServidor(arquivosDir)), { mode: 0o600 });
  // Guarda só os mais recentes de cada tipo.
  for (const [prefixo, manter] of [['auto-', GUARDAR_AUTOMATICOS], ['antes-de-restaurar-', GUARDAR_ANTES_DE_RESTAURAR]] as const) {
    const lista = (await readdir(pasta)).filter((n) => n.startsWith(prefixo) && n.endsWith('.dcbackup')).sort().reverse();
    for (const velho of lista.slice(manter)) await rm(join(pasta, velho), { force: true });
  }
}

/** Backups guardados no servidor, do mais novo para o mais velho. */
export async function backupsDoServidor(ator: Ator, arquivosDir: string) {
  exigirProprietario(ator);
  const pasta = join(arquivosDir, PASTA_BACKUPS);
  const nomes = (await readdir(pasta).catch(() => [])).filter((n) => n.endsWith('.dcbackup')).sort().reverse();
  return Promise.all(
    nomes.map(async (nome) => {
      const s = await stat(join(pasta, nome));
      return { nome, tipo: nome.startsWith('auto-') ? ('automatico' as const) : ('antes_de_restaurar' as const), tamanho: s.size, criadoEm: s.mtime };
    }),
  );
}

/** Baixar um backup guardado: sai do servidor com a senha de quem baixa. */
export async function baixarDoServidor(db: Db, ator: Ator, arquivosDir: string, nome: string, senha: unknown): Promise<Buffer> {
  exigirProprietario(ator);
  const s = exigirSenha(senha);
  if (!/^[a-z0-9-]+\.dcbackup$/.test(nome)) throw new ErroDeRegra('backup_invalido', 'Backup não encontrado', 404);
  const guardado = await readFile(join(arquivosDir, PASTA_BACKUPS, nome)).catch(() => null);
  if (!guardado) throw new ErroDeRegra('backup_invalido', 'Backup não encontrado', 404);
  const arquivo = cifrar(decifrar(guardado, await chaveDoServidor(arquivosDir)), s);
  await registrarAuditoria(db, { autor_id: ator.id, acao: 'backup.baixar', entidade: 'backup', entidade_id: nome, depois: { tamanho: arquivo.length } });
  return arquivo;
}

/** (b): um por dia, de madrugada (a partir das 3h); chamado de hora em hora, faz só se ainda não fez hoje. */
export async function backupAutomatico(db: Kysely<Database>, arquivosDir: string, instante = new Date()): Promise<boolean> {
  const hora = Number(new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23' }).format(instante));
  if (hora < 3) return false;
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(instante);
  const pasta = join(arquivosDir, PASTA_BACKUPS);
  if ((await readdir(pasta).catch(() => [])).some((n) => n.startsWith(`auto-${dia}`))) return false;
  await guardarNoServidor(arquivosDir, `auto-${dia}`, await gerarBackup(db, arquivosDir, instante));
  return true;
}

/**
 * EST-07 (decisão de 08/12/2026): a cópia para o Google Drive vai aberta, sem chave. Devolve o
 * backup automático mais novo (ou o do dia pedido, AAAA-MM-DD) já destrancado, com o nome.
 */
export async function automaticoAberto(arquivosDir: string, dia?: string): Promise<{ nome: string; conteudoGz: Buffer } | null> {
  const pasta = join(arquivosDir, PASTA_BACKUPS);
  const nomes = (await readdir(pasta).catch(() => [])).filter((n) => n.startsWith(`auto-${dia ?? ''}`) && n.endsWith('.dcbackup')).sort();
  const nome = nomes.at(-1);
  if (!nome) return null;
  const conteudoGz = decifrar(await readFile(join(pasta, nome)), await chaveDoServidor(arquivosDir));
  resumoDoBackup(conteudoGz);
  return { nome: nome.replace(/\.dcbackup$/, ''), conteudoGz };
}
