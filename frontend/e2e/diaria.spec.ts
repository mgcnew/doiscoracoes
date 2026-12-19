import { test, expect, entrarComo } from './fixtures';

test('diária por turno do motoboy na ficha pelo celular', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await entrarComo(page, 'valdeci', '/funcionarios');
  await page.getByRole('button', { name: /Marcos Vieira/ }).click();
  await page.getByRole('button', { name: 'Editar ficha' }).click();
  const ficha = page.getByRole('dialog').last();
  await ficha.getByRole('button', { name: 'Diário' }).click();
  await expect(ficha.getByText('Dia do pagamento')).toHaveCount(0);
  await ficha.getByLabel('Diária do almoço').fill('50,00');
  await ficha.getByLabel('Diária da noite').fill('65,50');
  await ficha.getByRole('button', { name: 'Salvar ficha' }).click();
  await expect(page.getByRole('button', { name: 'Editar ficha' })).toBeVisible();
  await page.getByRole('button', { name: 'Editar ficha' }).click();
  await expect(ficha.getByLabel('Diária do almoço')).toHaveValue('50,00');
  await expect(ficha.getByLabel('Diária da noite')).toHaveValue('65,50');
  await expect(ficha.getByRole('button', { name: 'Diário' })).toHaveAttribute('aria-pressed', 'true');
});
