import { test, expect, entrarComo } from './fixtures';

test.describe('entregas', () => {
  test('despacha o pedido pronto com o motoboy escolhido', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/entregas');
    for (const nome of ['Marcos', 'Diego', 'Sérgio']) await expect(page.getByText(nome).first()).toBeVisible();
    await page.getByRole('radio', { name: /Diego/ }).check({ force: true });
    await page.getByRole('button', { name: 'Enviar com Diego' }).click();
    await expect(page.getByText('Pedido #1045 saiu com Diego.')).toBeVisible();
  });

  test('entrega em dinheiro vira pendência; repasse parcial e remuneração à parte', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/entregas');
    // "Na rua agora": cada entrega com o botão "Entregue".
    const naRua = page.locator('div', { has: page.getByText('#1047') }).filter({ has: page.getByRole('button', { name: 'Entregue', exact: true }) }).last();
    await naRua.getByRole('button', { name: 'Entregue', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Recebido R$ 126,00' }).click();
    await expect(page.getByText('Pedido #1047 entregue.')).toBeVisible();

    // O acerto fica no painel do entregador.
    const abrirMarcos = () => page.getByRole('button', { name: /^Marcos:/ }).filter({ visible: true }).first().click();
    await abrirMarcos();
    await page.getByRole('button', { name: 'Receber de Marcos' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Valor recebido agora').fill('100,00');
    await dialog.getByText('Pix na conta da casa').click();
    await dialog.getByRole('button', { name: 'Recebi R$ 100,00' }).click();
    await expect(page.getByText('R$ 100,00 recebidos de Marcos.')).toBeVisible();

    await abrirMarcos();
    await expect(page.getByRole('dialog').getByText(/^Deve/)).toContainText('R$ 26,00');
    await page.getByRole('dialog').getByRole('button', { name: 'Pagar remuneração' }).click();
    await expect(page.getByRole('dialog').getByText('Marcos ainda deve R$ 26,00')).toBeVisible();
  });

  test.describe('no celular do entregador', () => {
    // O link "Meu acerto" fica na barra inferior, que só existe abaixo de 768 px.
    test.use({ viewport: { width: 390, height: 844 } });

    test('divide dinheiro e voucher no celular do entregador', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await entrarComo(page, 'marcos', '/entregador');
      await page.getByRole('button', { name: 'Entreguei e recebi R$ 126,00' }).click();
      const modal = page.getByRole('dialog');
      await modal.getByText('Dividir pagamento').click();
      const confirmar = modal.getByRole('button', { name: /Confirmar/ });
      await modal.getByLabel('Valor 1').fill('130');
      await expect(confirmar).toBeDisabled();
      await modal.getByLabel('Valor 1').fill('50');
      await expect(modal.getByText('Restante R$ 76,00')).toBeVisible();
      await modal.getByText(/Adicionar forma/).click();
      await modal.getByLabel('Valor 2').fill('16,50');
      await expect(modal.getByText('Restante R$ 59,50')).toBeVisible();
      await modal.getByText('Remover parte 3').click();
      await modal.getByRole('combobox').nth(1).click();
      await page.getByRole('option', { name: /Voucher/ }).click();
      await modal.getByRole('combobox').nth(2).click();
      await page.getByRole('option', { name: 'Alelo' }).click();
      await confirmar.click();
      await expect(page.getByText('Pedido #1047 entregue.')).toBeVisible();
    });

    test('marca a entrega e vê os acertos anteriores', async ({ page }) => {
      await entrarComo(page, 'marcos', '/entregador');
      await expect(page.getByText('Ana Paula S.')).toBeVisible();
      await page.getByRole('button', { name: 'Entreguei e recebi R$ 126,00' }).click();
      await expect(page.getByRole('dialog').getByText(/Pix na minha conta|Pix na conta do entregador/)).toHaveCount(0);
      await page.getByRole('dialog').getByText('Pix na maquininha').click();
      await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click();
      await expect(page.getByText('Pedido #1047 entregue.')).toBeVisible();
      await page.getByRole('link', { name: 'Meu acerto' }).click();
      await expect(page).toHaveURL(/\/entregador\/acerto$/);
      for (const dia of ['Sex 27/11', 'Qui 26/11', 'Qua 25/11']) await expect(page.getByText(dia)).toBeVisible();
    });
  });
});
