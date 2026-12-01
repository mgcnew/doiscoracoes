import { test, expect, entrarComo } from './fixtures';

test('caixa: troco, despesa, conferência, fechamento e próximo turno', async ({ page }) => {
  await entrarComo(page, 'rafael', '/caixa');
  const dialog = page.getByRole('dialog');

  // Valores pré-preenchidos do design vêm de services.caixa (info.sugestoes).
  await page.getByRole('button', { name: /^Adicionar troco/ }).click();
  await expect(dialog.getByRole('textbox').first()).toHaveValue('50,00');
  await expect(dialog.getByLabel('De onde veio')).toHaveValue('Cofre');
  await dialog.getByRole('button', { name: 'Adicionar troco' }).click();
  await expect(page.getByText('Troco de R$ 50,00 adicionado.')).toBeVisible();

  await page.getByRole('button', { name: /^Pagar despesa/ }).click();
  await expect(dialog.getByLabel('O que foi pago')).toHaveValue('Gás de cozinha, botijão reserva');
  await expect(dialog.getByLabel('Categoria').locator('option')).toHaveText(['Compras do dia a dia', 'Gás', 'Manutenção', 'Limpeza', 'Embalagens', 'Outros']);
  await dialog.getByRole('button', { name: 'Cancelar' }).click();

  // 378,40 esperados no design + 50,00 de troco.
  await page.getByRole('button', { name: /^Fechar caixa/ }).click();
  const contado = page.getByLabel('Dinheiro contado na gaveta');
  await expect(contado).toHaveValue('371,50');
  await contado.fill('428,40');
  await page.getByRole('button', { name: 'Fechar caixa', exact: true }).last().click();
  await expect(page.getByText('Histórico de fechamentos')).toBeVisible();
  await expect(page.getByText('Rafael, agora')).toBeVisible();
  await expect(page.getByText('Juliana, justificou')).toBeVisible();

  await page.getByRole('button', { name: 'Abrir próximo turno' }).click();
  await expect(page.getByRole('heading', { name: 'Abrir caixa' })).toBeVisible();
  await expect(page.getByText(/Juliana fechou o turno da tarde às 15h22/)).toBeVisible();
});
