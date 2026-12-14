import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { htmlParaEscPos } from './src/lib/rawbt.ts';

function enviar(script: string, bytes: Uint8Array) {
  return new Promise<void>((ok, falha) => {
    const ps = execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, timeout: 20000 }, (erro) => erro ? falha(erro) : ok());
    ps.stdin?.on('error', falha);
    ps.stdin?.end(bytes);
  });
}

export const celark: Plugin = {
  name: 'celark-usb',
  apply: 'serve',
  configureServer(server) {
    if (process.platform !== 'win32' || server.config.env.VITE_CELARK !== '1') return;
    const script = readFileSync(resolve(server.config.root, 'cupom.ps1'), 'utf8');
    let ocupado = false;
    server.middlewares.use('/imprimir-usb', async (req, res) => {
      const { host, origin } = req.headers;
      const fim = (status: number) => { res.writeHead(status).end(); };
      const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '');
      const hostLocal = ['127.0.0.1', 'localhost', '[::1]'].some(nome => host === nome + ':' + req.socket.localPort);
      if (!local || !hostLocal ||
          origin !== 'http://' + host || req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return fim(403);
      if (ocupado) return fim(409);
      ocupado = true;
      try {
        const partes: Buffer[] = [];
        let tamanho = 0;
        for await (const parte of req) {
          tamanho += parte.length;
          if (tamanho > 524288) return fim(413);
          partes.push(parte);
        }
        const { corpo, bobina } = JSON.parse(Buffer.concat(partes).toString());
        if (typeof corpo !== 'string' || !corpo.trim() || !['58', '80'].includes(bobina)) return fim(400);
        const dados = htmlParaEscPos(corpo, bobina === '58' ? 32 : 48);
        if (dados.length > 131072) return fim(413);
        await enviar(script, dados);
        fim(204);
      } catch (erro) {
        fim(erro instanceof SyntaxError ? 400 : 502);
      } finally {
        ocupado = false;
      }
    });
  },
};
