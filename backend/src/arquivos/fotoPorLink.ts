import { lookup } from 'node:dns/promises';
import { request as http } from 'node:http';
import { request as https } from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { z } from 'zod';
import { ErroDeRegra } from '../erros.ts';
import { TAMANHO_MAXIMO_FOTO, tipoDaFoto } from './fotos.ts';

/**
 * FOT-002: foto por link. O navegador não consegue baixar imagem de outro site (o site bloqueia),
 * então o servidor baixa e devolve para o aparelho enquadrar, como um arquivo escolhido. Só
 * endereço público (nada da rede interna da VPS), até 3 redirecionamentos, 10 s e o tamanho máximo
 * da foto; só JPG, PNG ou WebP de verdade (pelos primeiros bytes).
 */

const linkSchema = z.object({ url: z.url({ protocol: /^https?$/, error: 'Cole o link da imagem, começando com http:// ou https://' }).max(2000) });

/** Rede interna, a própria máquina e endereços reservados: o servidor não acessa por link. */
export function enderecoInterno(ip: string): boolean {
  const v4 = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  if (isIP(v4) === 4) {
    const [a = 0, b = 0] = v4.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  const s = ip.toLowerCase();
  return s === '::' || s === '::1' || s.startsWith('fc') || s.startsWith('fd') || s.startsWith('fe8') || s.startsWith('fe9') || s.startsWith('fea') || s.startsWith('feb') || s.startsWith('ff');
}

/** Resolve o nome e recusa endereço interno na hora de conectar (sem troca de endereço no meio). */
const lookupSeguro: LookupFunction = (host, opcoes, cb) => {
  lookup(host, { all: true })
    .then((lista) => {
      const bom = lista.find((x) => !enderecoInterno(x.address));
      if (!bom || lista.some((x) => enderecoInterno(x.address))) return cb(new ErroDeRegra('link_interno', 'Esse link não é de um site público'), '', 4);
      if (opcoes.all) return (cb as unknown as (e: null, l: typeof lista) => void)(null, lista);
      cb(null, bom.address, bom.family);
    })
    .catch(() => cb(new ErroDeRegra('link_sem_site', 'Não achei esse site. Confira o link'), '', 4));
};

interface Opcoes {
  /** Só nos testes: aceita o servidor local. */
  permitirInterno?: boolean;
  tempoMs?: number;
}

function baixar(url: URL, opcoes: Opcoes, saltos: number): Promise<Buffer> {
  if (!opcoes.permitirInterno && isIP(url.hostname.replace(/^\[|\]$/g, '')) && enderecoInterno(url.hostname.replace(/^\[|\]$/g, ''))) {
    return Promise.reject(new ErroDeRegra('link_interno', 'Esse link não é de um site público'));
  }
  return new Promise((ok, falha) => {
    const req = (url.protocol === 'https:' ? https : http)(
      url,
      {
        method: 'GET',
        headers: { 'user-agent': 'DoisCoracoes/1.0 (foto do cardapio)', accept: 'image/avif,image/webp,image/png,image/jpeg,image/*' },
        timeout: opcoes.tempoMs ?? 10_000,
        ...(!opcoes.permitirInterno && { lookup: lookupSeguro }),
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          if (saltos >= 3) return falha(new ErroDeRegra('link_redireciona', 'O link redireciona demais. Abra a imagem e copie o link dela'));
          try {
            const proximo = new URL(res.headers.location, url);
            if (!/^https?:$/.test(proximo.protocol)) return falha(new ErroDeRegra('link_invalido', 'O link precisa começar com http:// ou https://'));
            return baixar(proximo, opcoes, saltos + 1).then(ok, falha);
          } catch {
            return falha(new ErroDeRegra('link_invalido', 'O link redireciona para um endereço inválido'));
          }
        }
        if (status !== 200) {
          res.resume();
          return falha(new ErroDeRegra('link_falhou', `O site não entregou a imagem (código ${status})`));
        }
        const partes: Buffer[] = [];
        let total = 0;
        res.on('data', (parte: Buffer) => {
          total += parte.length;
          if (total > TAMANHO_MAXIMO_FOTO * 3) {
            req.destroy();
            falha(new ErroDeRegra('arquivo_grande', 'A imagem do link é grande demais', 413));
          } else partes.push(parte);
        });
        res.on('end', () => ok(Buffer.concat(partes)));
        res.on('error', falha);
      },
    );
    req.on('timeout', () => req.destroy(new ErroDeRegra('link_demorou', 'O site demorou demais para responder')));
    req.on('error', (e) => falha(e instanceof ErroDeRegra ? e : new ErroDeRegra('link_falhou', 'Não consegui baixar a imagem desse link')));
    req.end();
  });
}

/** Devolve a imagem em base64 para o aparelho enquadrar e reduzir antes de salvar. */
export async function fotoDoLink(entrada: unknown, opcoes: Opcoes = {}): Promise<{ conteudo: string; mime: string }> {
  const { url } = linkSchema.parse(entrada);
  const bytes = await baixar(new URL(url), opcoes, 0);
  const tipo = tipoDaFoto(bytes);
  if (!tipo) throw new ErroDeRegra('tipo_invalido', 'O link não é de uma imagem JPG, PNG ou WebP. Abra a imagem e copie o link dela', 415);
  return { conteudo: bytes.toString('base64'), mime: tipo.mime };
}
