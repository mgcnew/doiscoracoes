import { test, expect, entrarComo } from './fixtures';

test('salva quilômetros fracionados e simula o excedente', async ({ page }) => {
  await entrarComo(page, 'valdeci', '/configuracoes');
  const abrir = () => page.getByRole('button', { name: /^Taxa de entrega/ }).first().click();
  await abrir();
  const base = page.getByLabel('Vale até (km)', { exact: true });
  const limite = page.getByLabel('Entrega até (km)', { exact: true });
  await base.fill('2');
  await page.getByRole('button', { name: /Diminuir meio km em Vale/ }).click();
  await expect(base).toHaveValue('1,5');
  await limite.fill('6.5');
  await expect(page.getByText(/2 × R/)).toBeVisible();
  await page.getByLabel('Simular distância (km)').fill('2,5');
  await expect(page.getByText(/1 × R/)).toBeVisible();
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText('Tudo salvo')).toBeVisible();
  await page.getByRole('button', { name: 'Configurações', exact: true }).click();
  await abrir();
  await expect(base).toHaveValue('1,5');
  await expect(limite).toHaveValue('6,5');
});
