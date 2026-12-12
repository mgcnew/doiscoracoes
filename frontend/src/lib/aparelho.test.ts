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
    vi.resetModules();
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
