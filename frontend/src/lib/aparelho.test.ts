import { afterEach, describe, expect, it, vi } from 'vitest';

function aparelhoCom(salvo: string | null) {
  const guardado = new Map<string, string>(salvo === null ? [] : [['dc.aparelho', salvo]]);
  const dataset: Record<string, string> = {};
  vi.stubGlobal('window', {
    localStorage: { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => guardado.set(k, v) },
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  vi.stubGlobal('document', { documentElement: { dataset } });
  return { guardado, dataset };
}

describe('preferências do aparelho (INT-005)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('ativa a Celark no caixa local e respeita a escolha do navegador', async () => {
    aparelhoCom(null);
    vi.stubEnv('VITE_CELARK', '1');
    Object.assign(window, { location: { hostname: '127.0.0.1' } });
    const app = await import('./aparelho');
    expect(app.preferenciasDoAparelho().impressao).toBe('usb');
    app.mudarAparelho({ impressao: 'navegador' });
    vi.resetModules();
    expect((await import('./aparelho')).preferenciasDoAparelho().impressao).toBe('navegador');
  });

  it.each(['localhost', '127.0.0.1', '[::1]'])('usa USB em %s mesmo com o padrão antigo salvo', async (hostname) => {
    aparelhoCom(JSON.stringify({ impressao: 'navegador', modoPdv: true, bobina: '80' }));
    vi.stubEnv('VITE_CELARK', '1');
    Object.assign(window, { location: { hostname } });
    const app = await import('./aparelho');
    expect(app.preferenciasDoAparelho()).toEqual({ impressao: 'usb', modoPdv: true, bobina: '80' });
    const enviar = vi.fn().mockResolvedValue({ status: 204 });
    vi.stubGlobal('fetch', enviar);
    const { imprimirHtml } = await import('./imprimir');
    const corpo = '<h1>PEDIDO #1010</h1>';
    await imprimirHtml(corpo);
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(enviar).toHaveBeenCalledWith('/imprimir-usb', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ corpo, bobina: '80' }),
    }));
  });

  it('sem escolha, 80 mm e modo normal', async () => {
    const { dataset } = aparelhoCom(null);
    const { preferenciasDoAparelho } = await import('./aparelho');
    expect(preferenciasDoAparelho()).toEqual({ bobina: '80', impressao: 'navegador', modoPdv: false });
    expect(dataset.modo).toBeUndefined();
  });

  it('a escolha fica gravada e volta ao abrir de novo', async () => {
    const { guardado, dataset } = aparelhoCom(null);
    const { mudarAparelho } = await import('./aparelho');
    mudarAparelho({ bobina: '58', impressao: 'rawbt', modoPdv: true });
    expect(dataset.modo).toBe('pdv');
    vi.resetModules();
    aparelhoCom(guardado.get('dc.aparelho') ?? null);
    const { preferenciasDoAparelho } = await import('./aparelho');
    expect(preferenciasDoAparelho()).toEqual({ bobina: '58', impressao: 'rawbt', modoPdv: true });
  });

  it('valor estranho guardado volta ao padrão', async () => {
    aparelhoCom('{"bobina":"110","modoPdv":"sim"}');
    const { preferenciasDoAparelho } = await import('./aparelho');
    expect(preferenciasDoAparelho()).toEqual({ bobina: '80', impressao: 'navegador', modoPdv: false });
  });
});
