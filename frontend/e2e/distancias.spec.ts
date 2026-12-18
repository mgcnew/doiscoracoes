import { test, expect, entrarComo } from './fixtures';

test('taxa de entrega por faixas: edita, simula e salva km fracionado', async ({ page }) => {
  await entrarComo(page, 'valdeci', '/configuracoes');
  const abrir = () => page.getByRole('button', { name: /^Taxa de entrega/ }).first().click();
  await abrir();
  const faixa = (n: number) => page.getByRole('group', { name: `Faixa ${n}` });

  // Começa da regra antiga: até 3 km, 4 km... até 8 km. Deixa só duas faixas e acrescenta uma.
  while (await page.getByRole('group', { name: /^Faixa \d+$/ }).count() > 2) {
    await page.getByRole('button', { name: /^Tirar a \d+ª faixa$/ }).last().click();
  }
  await faixa(1).getByLabel('Até (km)').fill('1,5');
  await faixa(1).getByLabel('Taxa').fill('5,00');
  await faixa(2).getByLabel('Até (km)').fill('2');
  await faixa(2).getByLabel('Taxa').fill('6,00');
  await page.getByRole('button', { name: 'Acrescentar faixa' }).click();
  await expect(faixa(3).getByLabel('Até (km)')).toHaveValue('2,5');
  await expect(faixa(3)).toContainText('a partir de 2 km');
  await faixa(3).getByLabel('Taxa').fill('7,00');

  const simular = page.getByLabel('Simular distância (km)');
  await simular.fill('1,6');
  await expect(page.getByText('Faixa de 1,5 a 2 km.')).toBeVisible();
  await simular.fill('0.8');
  await expect(page.getByText('Faixa de 0 a 1,5 km.')).toBeVisible();
  await simular.fill('2,6');
  await expect(page.getByText(/Fora da área de entrega \(vai até 2,5 km\)/)).toBeVisible();

  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText('Tudo salvo')).toBeVisible();
  await page.getByRole('button', { name: 'Configurações', exact: true }).click();
  await abrir();
  await expect(faixa(1).getByLabel('Até (km)')).toHaveValue('1,5');
  await expect(faixa(3).getByLabel('Até (km)')).toHaveValue('2,5');
  await expect(faixa(3).getByLabel('Taxa')).toHaveValue('7,00');
});
