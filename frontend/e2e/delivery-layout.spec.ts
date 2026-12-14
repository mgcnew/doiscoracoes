import { entrarComo, expect, test } from './fixtures';

for (const [width, height] of [[1494, 722], [1280, 600], [1024, 768], [768, 900], [390, 844], [320, 640]] as const) {
  test(`Delivery com troco em ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await entrarComo(page, 'valdeci', '/pedidos/novo');
    await page.getByRole('button', { name: 'Delivery', exact: true }).click();
    const cliente = page.getByText('Luciana Moraes, (35) 99812-4470');
    const pagamento = page.getByRole('group', { name: 'Como o cliente vai pagar' });
    await pagamento.getByRole('button', { name: 'Dinheiro' }).click();
    const troco = page.getByLabel('Troco para (opcional)');
    await troco.fill('100,00');
    const busca = page.getByLabel('Buscar produto');
    const limite = async (el: typeof busca) => el.evaluate(e => e.getBoundingClientRect().bottom);
    const topo = async (el: typeof busca) => el.evaluate(e => e.getBoundingClientRect().top);
    expect(await limite(cliente)).toBeLessThanOrEqual(await topo(pagamento));
    expect(await limite(troco)).toBeLessThanOrEqual(await topo(busca));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await busca.fill('marmita de frango');
    await page.getByRole('button', { name: 'Adicionar Marmita de frango, Reforçada' }).click();
    if (width >= 768) {
      await expect(page.locator('#comanda').getByRole('button', { name: /Enviar para preparo/ })).toBeInViewport({ ratio: 0.99 });
    } else {
      await expect(page.locator('a[href="#comanda"]')).toBeInViewport();
    }
  });
}
