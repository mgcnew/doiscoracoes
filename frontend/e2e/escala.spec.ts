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


test('escala com repetição semanal e confirmação pelo celular', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await entrarComo(page, 'valdeci', '/funcionarios');
  await page.getByRole('link', { name: 'Escala de trabalho' }).first().click();
  const turno = page.getByRole('button', { name: /Marcos Vieira, .*Almoço/ });
  await turno.click();
  const modal = page.getByRole('dialog');
  await modal.getByText(/Repetir toda semana/).click();
  await modal.getByText('Salvar escala').click();
  await expect(turno).toContainText('Entregador');
  await page.getByRole('button', { name: 'Próxima semana' }).click();
  await expect(turno).toContainText('Entregador');
  await page.getByRole('button', { name: 'Semana anterior' }).click();
  await expect(turno).toContainText('Entregador');
  await turno.click();
  await modal.getByText('Confirmar presença').click();
  await expect(turno).toContainText('✓ Entregador');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test('destaca folgas de turno e do dia inteiro na escala e no sino', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await entrarComo(page, 'valdeci', '/escala');
  for (const turno of ['Almoço', 'Noite']) {
    await page.getByRole('button', { name: new RegExp('Marcos Vieira, .*' + turno) }).click();
    const modal = page.getByRole('dialog');
    await escolher(page, modal.getByLabel('Função ou descanso'), 'Folga');
    await modal.getByText('Salvar escala').click();
    const periodo = turno === 'Almoço' ? 'Almoço' : 'Dia inteiro';
    await expect(page.getByRole('region', { name: 'Folgas do dia' })).toContainText('Marcos Vieira · ' + periodo);
    await page.getByRole('button', { name: /^(Abrir avisos|Avisos)/ }).first().click();
    const historico = page.getByRole('button', { name: /Histórico e outros avisos/ });
    if (await historico.isVisible()) await historico.click();
    const aviso = page.getByRole('region', { name: 'De folga hoje' });
    await expect(aviso).toContainText('Marcos Vieira');
    await expect(aviso).toContainText(periodo);
    await page.keyboard.press('Escape');
  }
});

test('escala pessoal sem edição e sem os colegas', async ({ page }) => {
  await entrarComo(page, 'marcos', '/escala');
  await expect(page.getByRole('heading', { name: 'Minha escala' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Rafael Lima,/ })).toHaveCount(0);
  await page.getByRole('button', { name: /, .*Almoço/ }).first().click();
  await expect(page.getByRole('dialog').getByText('Salvar escala')).toHaveCount(0);
  await expect(page.getByRole('dialog').getByText('Confirmar presença')).toHaveCount(0);
});
