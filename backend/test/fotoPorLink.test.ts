import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { enderecoInterno, fotoDoLink } from '../src/arquivos/fotoPorLink.ts';

// PNG de 1×1 (só a assinatura e o começo bastam para conferir o tipo).
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489', 'hex');

let servidor: Server;
let base = '';
beforeAll(async () => {
  servidor = createServer((req, res) => {
    if (req.url === '/foto.png') return res.writeHead(200, { 'content-type': 'image/png' }).end(PNG);
    if (req.url === '/pagina') return res.writeHead(200, { 'content-type': 'text/html' }).end('<html>não é foto</html>');
    if (req.url === '/volta') return res.writeHead(302, { location: '/foto.png' }).end();
    if (req.url === '/laco') return res.writeHead(302, { location: '/laco' }).end();
    res.writeHead(404).end();
  });
  await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((ok) => servidor.close(() => ok())));

describe('foto por link (FOT-002)', () => {
  const local = { permitirInterno: true };

  it('baixa a imagem, seguindo redirecionamento, e devolve em base64 com o tipo', async () => {
    expect(await fotoDoLink({ url: `${base}/foto.png` }, local)).toEqual({ conteudo: PNG.toString('base64'), mime: 'image/png' });
    expect((await fotoDoLink({ url: `${base}/volta` }, local)).mime).toBe('image/png');
  });

  it('recusa o que não é imagem, página de erro e redirecionamento sem fim', async () => {
    await expect(fotoDoLink({ url: `${base}/pagina` }, local)).rejects.toMatchObject({ code: 'tipo_invalido' });
    await expect(fotoDoLink({ url: `${base}/nada` }, local)).rejects.toMatchObject({ code: 'link_falhou' });
    await expect(fotoDoLink({ url: `${base}/laco` }, local)).rejects.toMatchObject({ code: 'link_redireciona' });
    await expect(fotoDoLink({ url: 'ftp://exemplo.com/a.png' })).rejects.toThrow();
  });

  it('não acessa a rede interna nem a própria máquina', async () => {
    await expect(fotoDoLink({ url: `${base}/foto.png` })).rejects.toMatchObject({ code: 'link_interno' });
    await expect(fotoDoLink({ url: 'http://localhost:1/foto.png' })).rejects.toMatchObject({ code: 'link_interno' });
    for (const ip of ['10.0.0.5', '172.20.1.1', '192.168.0.10', '127.0.0.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1']) {
      expect(enderecoInterno(ip), ip).toBe(true);
    }
    for (const ip of ['8.8.8.8', '172.32.0.1', '2804:14c::1']) expect(enderecoInterno(ip), ip).toBe(false);
  });
});
