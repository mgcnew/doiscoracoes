import { test, expect, entrarComo, escolher } from './fixtures';

test('escala de atendimento e entrega por turno', async ({ page }) => {
  await entrarComo(page, 'valdeci', '/permissoes');
  const equipe = page.getByRole('region', { name: 'Equipe' });
  const garcom = equipe.getByRole('button', { name: /Paulo Henrique/ });
  await garcom.click();
  await page.getByLabel('Atendimento e entrega por turno').check();
  await expect(page.getByLabel('Almoço')).toContainText('Garçom');
  await expect(page.getByLabel('Noite')).toContainText('Entregador');
  await escolher(page, page.getByLabel('Noite'), 'As duas funções');
  const salvar = page.getByRole('button', { name: /Salvar alterações de Paulo Henrique/ });
  await salvar.click();
  await expect(salvar).toBeDisabled();
  await equipe.getByRole('button', { name: /Rafael Lima/ }).click();
  await garcom.click();
  await expect(page.getByLabel('Noite')).toContainText('As duas funções');
});
