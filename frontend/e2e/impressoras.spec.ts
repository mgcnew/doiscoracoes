import { entrarComo, expect, test } from './fixtures';

test('Android mantém o perfil da Tomate separado do Elgin', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await entrarComo(page, 'valdeci', '/configuracoes?secao=impressao');
  const abrir = async () => {
    const painel = page.locator('details').filter({ hasText: 'Tomate Bluetooth' });
    if (!(await painel.getByText('Impressora deste Android').isVisible())) await painel.locator('summary').click();
    return painel;
  };
  const painel = await abrir();
  await painel.getByLabel('Modelo no RawBT').selectOption('tomate');
  await expect(painel.getByLabel('Bobina')).toHaveValue('58');
  await expect(painel.getByLabel('Corte automático')).not.toBeChecked();
  await painel.getByLabel('Vias').selectOption('2');
  await painel.getByLabel('Modelo').selectOption('elgin');
  await expect(painel.getByLabel('Vias')).toHaveValue('1');
  await painel.getByLabel('Caracteres').selectOption('texto');
  await page.reload();
  await expect(painel.locator('summary')).toBeVisible();
  await abrir();
  await expect(painel.getByLabel('Caracteres')).toHaveValue('texto');
  await painel.getByLabel('Modelo').selectOption('tomate');
  await expect(painel.getByLabel('Vias')).toHaveValue('2');
  await expect(painel.getByLabel('Caracteres')).toHaveValue('cp850');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
