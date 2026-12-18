import { test, expect, entrarComo } from './fixtures';

test('divisão personalizada distribui os centavos e prepara a próxima parte', async ({ page }) => {
  await entrarComo(page, 'valdeci', '/pedidos/1052/pagamento');
  await page.getByRole('button', { name: 'Personalizado' }).click();
  const pessoas = page.getByLabel('Quantidade de pessoas');
  await pessoas.fill('1');
  await expect(page.getByText('Informe pelo menos 2 pessoas.')).toBeVisible();
  await pessoas.fill('6');
  await expect(page.getByText('4 × R$ 7,48 + 2 × R$ 7,49')).toBeVisible();
  await page.getByRole('button', { name: /Registrar R\$ 7,48 em dinheiro/ }).click();
  await expect(pessoas).toHaveValue('5');
  await expect(page.getByText('3 × R$ 7,48 + 2 × R$ 7,49')).toBeVisible();
  await page.getByRole('button', { name: 'Não', exact: true }).click();
  await expect(page.getByRole('button', { name: /Registrar R\$ 37,42 em dinheiro/ })).toBeVisible();
});

test('atalhos de dinheiro e ações depois de receber por Pix', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await entrarComo(page, 'valdeci', '/pedidos/1052/pagamento');
  await page.getByRole('button', { name: 'R$ 50', exact: true }).click();
  await expect(page.getByText('R$ 5,10', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBe(0);
  await page.getByRole('button', { name: 'Valor exato' }).click();
  await expect(page.getByText('Troco a devolver').locator('..')).toContainText('R$ 0,00');
  await page.getByRole('radio', { name: 'Pix', exact: true }).click();
  await page.getByRole('button', { name: /Registrar .*em pix/i }).click();
  await expect(page.getByText('Conta quitada')).toBeVisible();
  await expect(page.getByText('Dividir o que falta em partes iguais')).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Imprimir cupom' })).toBeInViewport();
  await expect(page.getByRole('link', { name: 'Voltar aos pedidos' })).toBeInViewport();
});
