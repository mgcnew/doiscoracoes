import { test, expect, entrarComo } from './fixtures';

test.describe('avisos à equipe (AVI-001)', () => {
  test('o que já esperava ao abrir começa recolhido; "Vi" tira deste aparelho e o título conta', async ({ page }) => {
    await entrarComo(page, 'rafael', '/caixa');
    // Pedido #1051 do cardápio esperando e a mesa 9 que pediu a conta: botão recolhido, sem cobrir a página.
    const sino = page.getByRole('button', { name: 'Abrir avisos (2)' });
    await expect(sino).toBeVisible();
    await expect(page).toHaveTitle(/^\(2\) Caixa do turno/);
    await sino.click();
    const painel = page.getByRole('region', { name: 'Avisos' });
    await expect(painel).toContainText('Pedido novo #1051 pelo cardápio digital');
    await expect(painel).toContainText('Mesa 9 pediu a conta');
    await painel.locator('li', { hasText: 'Pedido novo #1051' }).getByRole('button', { name: 'Vi' }).click();
    await expect(painel).not.toContainText('Pedido novo #1051');
    await expect(page).toHaveTitle(/^\(1\) Caixa do turno/);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Abrir avisos (1)' })).toBeVisible();
  });

  test('pedido de balcão pronto avisa o caixa', async ({ page }) => {
    await entrarComo(page, 'rafael', '/pedidos');
    await page.locator('article', { hasText: '#1052' }).getByRole('button', { name: 'Marcar como pronto' }).click();
    const painel = page.getByRole('region', { name: 'Avisos' });
    await expect(painel).toContainText('Pedido #1052 pronto: Balcão');
  });

  test('o garçom de salão não recebe o pedido novo do cardápio', async ({ page }) => {
    await entrarComo(page, 'paulo', '/mesas');
    await expect(page.getByRole('heading', { name: 'Mesas' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Abrir avisos/ })).toHaveCount(0);
  });
});
