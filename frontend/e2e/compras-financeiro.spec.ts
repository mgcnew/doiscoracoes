import { test, expect, entrarComo, opcoesDe } from './fixtures';

test.describe('compras e financeiro', () => {
  test('nota fiscal: item novo bloqueia, falta registrada e as 2 parcelas viram contas a pagar', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/compras/nota-fiscal');
    await expect(page.getByText('NF-e 4907, Distribuidora Serra Bebidas').first()).toBeVisible();
    await expect(page.getByText('1 item novo precisa ser criado no estoque antes de continuar.')).toBeVisible();
    await page.getByRole('button', { name: 'Novo: criar no estoque' }).click();
    await page.getByRole('button', { name: 'Registrar entrada no estoque' }).click();
    await expect(page.getByText('A nota traz 2 parcelas em boleto')).toBeVisible();
    await expect(page.getByText(/Faltaram 6 un\. de Cerveja 600 ml/)).toBeVisible();
    await page.getByRole('button', { name: 'Confirmar compra' }).click();
    await expect(page.getByText('2 contas a pagar foram criadas, R$ 2.212,80, ligadas à NF-e 4907.')).toBeVisible();
    await expect(page.getByText('1 item ficou como pendência com o fornecedor. Resolva em Compras e fornecedores.')).toBeVisible();

    await page.getByRole('link', { name: 'Financeiro', exact: true }).filter({ visible: true }).first().click();
    await page.getByRole('button', { name: /^Todas/ }).click();
    // A lista do celular e a tabela do computador estão na página; conta só o que aparece.
    await expect(page.getByText('R$ 1.106,40').filter({ visible: true })).toHaveCount(2);
  });

  test('compra paga na hora em dinheiro sai do caixa do turno', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/compras');
    await page.getByRole('button', { name: 'Compra paga na hora' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Registrar compra' }).click();
    await expect(page.getByRole('heading', { name: 'Hortifrúti Central' })).toBeVisible();
    await expect(page.getByText('Registrado por Valdeci agora')).toBeVisible();

    await page.getByRole('link', { name: 'Caixa do turno' }).filter({ visible: true }).first().click();
    await expect(page.getByText('Tomate, cebola, pimentão, Hortifrúti Central')).toBeVisible();
  });

  test('financeiro: abas e listas de apoio dos formulários', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/financeiro');
    await expect(page.getByText('R$ 38.212,40')).toBeVisible();
    await page.getByRole('tab', { name: 'Contas a receber' }).click();
    await expect(page.getByText('Evento da Igreja Matriz')).toBeVisible();
    await page.getByRole('tab', { name: 'Despesas' }).click();
    await expect(page.getByText('R$ 64.318,45')).toBeVisible();
    await expect(page.getByText(/Gelo foi a mais frequente/)).toBeVisible();
    await page.getByRole('tab', { name: 'Contas bancárias' }).click();
    await expect(page.getByText('25/11, Valdeci, da conta reserva')).toBeVisible();

    await page.getByRole('tab', { name: 'Contas a pagar' }).click();
    await page.getByRole('button', { name: 'Nova conta a pagar' }).click();
    const dialog = page.getByRole('dialog');
    // Sugestões e listas no tema do sistema (no lugar do datalist e do select do navegador).
    await dialog.getByLabel('Fornecedor ou descrição').focus();
    await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(8);
    await page.keyboard.press('Escape');
    expect(await opcoesDe(page, dialog.getByLabel('Categoria'))).toHaveLength(8);
  });

  test('maquininha: conciliar com taxa; serviço: repasse limitado ao disponível', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/financeiro');
    await page.getByRole('tab', { name: 'Maquininha' }).click();
    await page.getByText('Vale-refeição, Mesa 3').click();
    await page.getByRole('button', { name: /^Conciliar 1/ }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Caiu na conta').fill('94,00');
    await expect(dialog.getByText(/R\$ 6,00 fica registrada como taxa da operadora/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Conciliar' }).click();
    await expect(page.getByText(/Repasse de R\$ 94,00 conciliado, R\$ 6,00 de taxa/)).toBeVisible();
    await expect(page.getByText('Vale-refeição, Mesa 3')).toHaveCount(0);

    await page.getByRole('tab', { name: 'Serviço e gorjeta' }).click();
    await expect(page.getByText('R$ 286,50')).toBeVisible();
    await page.getByRole('button', { name: 'Repassar' }).first().click();
    await page.getByRole('dialog').getByLabel('Valor').fill('300,00');
    await page.getByRole('dialog').getByRole('button', { name: 'Registrar' }).click();
    await expect(page.getByRole('dialog').getByText('Acima do disponível para repasse')).toBeVisible();
  });
});
