import { test, expect, entrarComo, opcoesDe } from './fixtures';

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
  expect(await opcoesDe(page, dialog.getByLabel('Categoria'))).toEqual(['Compras do dia a dia', 'Gás', 'Manutenção', 'Limpeza', 'Embalagens', 'Outros']);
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

test('caixa: desfazer vira lançamento oposto, sangria opcional no fechamento (C-Q07)', async ({ page }) => {
  await entrarComo(page, 'rafael', '/caixa');
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: /^Adicionar troco/ }).click();
  await dialog.getByRole('button', { name: 'Adicionar troco' }).click();
  await page.getByRole('button', { name: 'Desfazer' }).click();
  // Nada é apagado: o troco continua na lista e aparece o lançamento desfeito (invariante 9).
  await expect(page.getByText('Lançamento desfeito')).toBeVisible();
  await expect(page.getByText('Desfeito: Cofre')).toBeVisible();

  // 378,40 esperados no design; leva 178,40 e deixa 200,00 para o próximo turno.
  await page.getByRole('button', { name: /^Fechar caixa/ }).click();
  await page.getByLabel('Dinheiro contado na gaveta').fill('378,40');
  await page.getByLabel('Retirar agora').fill('178,40');
  await expect(page.getByText('Fica na gaveta para o próximo turno')).toBeVisible();
  await page.getByRole('button', { name: 'Fechar caixa', exact: true }).last().click();
  await expect(page.getByText('Leve R$ 178,40 da sangria e deixe R$ 200,00 na gaveta para o próximo turno.')).toBeVisible();
});
