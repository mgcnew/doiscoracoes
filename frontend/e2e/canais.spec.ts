import { test, expect, entrarComo } from './fixtures';

test('permite despachar com outro entregador além do sugerido', async ({ page }) => {
  await entrarComo(page, 'valdeci', '/pedidos');
  await page.getByRole('button', { name: 'Escolher entregador' }).first().click();
  const modal = page.getByRole('dialog');
  await expect(modal.getByRole('button', { name: /Sérgio/ })).toContainText('Sugerido');
  await expect(modal.getByRole('button', { name: /Diego/ })).toBeVisible();
  await modal.getByRole('button', { name: /Marcos/ }).click();
  await expect(page.getByText(/saiu para entrega com Marcos/).first()).toBeVisible();
});

test('restringe um tamanho ao salão sem alterar os demais', async ({ page }) => {
  await entrarComo(page, 'valdeci', '/produtos');
  const editar = page.getByRole('button', { name: /^(Editar )?Calabresa/ }).first();
  await editar.click();
  const modal = page.getByRole('dialog');
  const abrir = () => modal.locator('summary').filter({ hasText: 'Onde vender' }).click();
  await abrir();
  const media = modal.locator('fieldset').filter({ hasText: 'Média' });
  await media.getByRole('button', { name: 'Só salão' }).click();
  await modal.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(modal).toBeHidden();
  await editar.click();
  await abrir();
  await expect(media.getByLabel('Balcão')).not.toBeChecked();
  await expect(media.getByLabel('Salão e QR da mesa')).toBeChecked();
  await expect(modal.locator('fieldset').filter({ hasText: 'Grande' }).getByLabel('Balcão')).toBeChecked();
});
