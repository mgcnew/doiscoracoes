import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { ErroDeRegra } from '../erros.ts';

/**
 * FOT-001: fotos da equipe e dos produtos. O aparelho já manda a foto reduzida e cortada; aqui só
 * confere o tipo pelos primeiros bytes e guarda com um nome sorteado, que é o que torna o endereço
 * impossível de adivinhar (a foto abre sem login: cardápio, tela de entrada, WhatsApp).
 */

export const TAMANHO_MAXIMO_FOTO = 3 * 1024 * 1024;

const TIPOS: Array<{ mime: string; ext: string; confere: (b: Buffer) => boolean }> = [
  { mime: 'image/jpeg', ext: 'jpg', confere: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/png', ext: 'png', confere: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: 'image/webp', ext: 'webp', confere: (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' },
];

/** JPG, PNG ou WebP pelos primeiros bytes; outro tipo devolve undefined. */
export const tipoDaFoto = (b: Buffer) => TIPOS.find((t) => t.confere(b));

const NOME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export const fotoSchema = z.object({
  /** Conteúdo em base64 (sem o prefixo data:). */
  conteudo: z.string().min(1),
});

const pasta = (dir: string) => join(dir, 'fotos');

/** Endereço da foto na API (relativo); null sem foto. */
export const urlDaFoto = (arquivo: string | null) => (arquivo ? `/fotos/${arquivo}` : null);

/** Confere e grava; devolve o nome do arquivo para guardar no cadastro. */
export async function guardarFoto(dir: string, entrada: unknown): Promise<string> {
  const { conteudo } = fotoSchema.parse(entrada);
  const bytes = Buffer.from(conteudo, 'base64');
  if (bytes.length === 0) throw new ErroDeRegra('arquivo_vazio', 'A foto está vazia');
  if (bytes.length > TAMANHO_MAXIMO_FOTO) throw new ErroDeRegra('arquivo_grande', 'A foto passa de 3 MB', 413);
  const tipo = tipoDaFoto(bytes);
  if (!tipo) throw new ErroDeRegra('tipo_invalido', 'Envie uma foto em JPG, PNG ou WebP', 415);
  const arquivo = `${randomUUID()}.${tipo.ext}`;
  await mkdir(pasta(dir), { recursive: true });
  await writeFile(join(pasta(dir), arquivo), bytes, { flag: 'wx', mode: 0o644 });
  return arquivo;
}

/** Apaga a foto antiga depois da troca; arquivo que já sumiu não é erro. */
export async function apagarFoto(dir: string, arquivo: string | null): Promise<void> {
  if (!arquivo || !NOME.test(arquivo)) return;
  await unlink(join(pasta(dir), arquivo)).catch(() => undefined);
}

/** Lê para servir; nome fora do padrão ou arquivo inexistente devolvem null (404). */
export async function lerFoto(dir: string, arquivo: string): Promise<{ bytes: Buffer; mime: string } | null> {
  const m = NOME.exec(arquivo);
  if (!m) return null;
  const bytes = await readFile(join(pasta(dir), arquivo)).catch(() => null);
  if (!bytes) return null;
  return { bytes, mime: m[1] === 'jpg' ? 'image/jpeg' : `image/${m[1] ?? 'webp'}` };
}
