import { test, expect, entrarComo } from './fixtures';

/**
 * Em telas de toque (`pointer: coarse`, Pixel 7 emulado), botões, abas, rádios
 * e links `.tap` têm no mínimo 44 px de altura (regra em `src/index.css`).
 * Os interruptores usam área de toque invisível e ficam fora da medida.
 */
const TELAS: Array<[pessoa: string, rota: string]> = [
  ['', '/entrar'],
  ['', '/cardapio'],
  ['valdeci', '/inicio'],
  ['valdeci', '/pedidos'],
  ['valdeci', '/pedidos/novo'],
  ['paulo', '/mesas/7'],
  ['rafael', '/caixa'],
  ['valdeci', '/financeiro'],
  ['valdeci', '/estoque'],
  ['marcos', '/entregador'],
];

for (const [pessoa, rota] of TELAS) {
  test(`${rota}: alvos de toque com pelo menos 44 px`, async ({ page }) => {
    if (pessoa) await entrarComo(page, pessoa, rota);
    else await page.goto(rota);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), 'emulação de toque ativa').toBe(true);
    const medidos = await page.evaluate(() => document.querySelectorAll("button:not([role='switch']), a.tap, [role='tab'], [role='radio']").length);
    expect(medidos).toBeGreaterThan(0);
    const pequenos = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("button:not([role='switch']), a.tap, [role='tab'], [role='radio']")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
        })
        .filter((el) => el.getBoundingClientRect().height < 43.5)
        .map((el) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}" ${Math.round(el.getBoundingClientRect().height)} px`),
    );
    expect(pequenos).toEqual([]);
  });
}
