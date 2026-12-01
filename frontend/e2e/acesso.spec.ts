import { test, expect } from './fixtures';

test.describe('acesso de demonstração', () => {
  test('entra pelo teclado, mantém a sessão ao recarregar e troca de pessoa', async ({ page }) => {
    await page.goto('/entrar');
    await page.getByRole('button', { name: /Rafael/ }).click();
    for (const d of '1234') await page.getByRole('button', { name: d, exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Bom trabalho, Rafael' })).toBeVisible();
    await page.getByRole('link', { name: 'Continuar' }).click();
    await expect(page).toHaveURL(/\/caixa$/);

    await page.reload();
    await expect(page).toHaveURL(/\/caixa$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Caixa do turno');

    await page.getByRole('button', { name: /Rafael/ }).filter({ visible: true }).first().click();
    await page.getByRole('button', { name: 'Trocar de pessoa' }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    await page.reload();
    await expect(page).toHaveURL(/\/entrar$/);
  });

  test('o código 0000 mostra o erro do design', async ({ page }) => {
    await page.goto('/entrar');
    await page.getByRole('button', { name: /Valdeci/ }).click();
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: '0', exact: true }).click();
    await expect(page.getByText(/código/i).first()).toBeVisible();
    await expect(page).toHaveURL(/\/entrar$/);
  });
});
