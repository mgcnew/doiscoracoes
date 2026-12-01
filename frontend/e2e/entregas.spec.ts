import { test, expect, entrarComo } from './fixtures';

test.describe('entregas', () => {
  test('despacha o pedido pronto com o motoboy escolhido', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/entregas');
    for (const nome of ['Marcos', 'Diego', 'Sérgio']) await expect(page.getByText(nome).first()).toBeVisible();
    await page.getByRole('button', { name: 'Enviar com Diego' }).click();
    await expect(page.getByText('Pedido #1045 saiu com Diego.')).toBeVisible();
  });

  test.describe('no celular do entregador', () => {
    // O link "Meu acerto" fica na barra inferior, que só existe abaixo de 768 px.
    test.use({ viewport: { width: 390, height: 844 } });

    test('marca a entrega e vê os acertos anteriores', async ({ page }) => {
      await entrarComo(page, 'marcos', '/entregador');
      await expect(page.getByText('Ana Paula S.')).toBeVisible();
      await page.getByRole('button', { name: 'Entreguei e recebi R$ 126,00' }).click();
      await page.getByRole('link', { name: 'Meu acerto' }).click();
      await expect(page).toHaveURL(/\/entregador\/acerto$/);
      for (const dia of ['Sex 27/11', 'Qui 26/11', 'Qua 25/11']) await expect(page.getByText(dia)).toBeVisible();
    });
  });
});
