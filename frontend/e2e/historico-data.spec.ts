import { test, expect, entrarComo } from './fixtures';

test('histórico troca a data e não mistura pedidos de outros dias', async ({ page }) => {
  await entrarComo(page, 'valdeci', '/pedidos/historico');
  const campo = page.getByLabel('Data dos pedidos');
  const hoje = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  await expect(campo).toHaveValue(hoje);
  await page.getByRole('button', { name: 'Ontem', exact: true }).click();
  await expect(page.getByText('Nenhum pedido encerrado nesta data.').filter({ visible: true })).toBeVisible();
  await campo.fill('2025-05-01');
  await expect(campo).toHaveValue('2025-05-01');
  await page.getByRole('button', { name: 'Hoje', exact: true }).click();
  await page.getByLabel('Buscar pedido').fill('#1041');
  await expect(page.getByRole('heading', { name: 'Pedido #1041' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Ontem', exact: true }).click();
  await expect(page.getByText('Nenhum pedido encerrado nesta data.').filter({ visible: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});
