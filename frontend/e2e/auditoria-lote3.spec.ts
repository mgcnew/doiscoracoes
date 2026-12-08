import { test, expect, entrarComo } from './fixtures';

test.describe('auditoria: correções e controles', () => {
  test('financeiro: corrigir e cancelar conta a pagar (FNC-003)', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/financeiro');
    await page.getByRole('button', { name: 'Corrigir a conta de Gás Fácil Distribuidora' }).filter({ visible: true }).first().click();
    const painel = page.getByRole('dialog', { name: 'Corrigir conta a pagar' });
    await painel.getByLabel('Valor').fill('600,00');
    await painel.getByRole('button', { name: 'Salvar correção' }).click();
    await expect(page.getByText('Conta de Gás Fácil Distribuidora corrigida.')).toBeVisible();
    await expect(page.getByText('R$ 600,00').filter({ visible: true }).first()).toBeVisible();

    await page.getByRole('button', { name: 'Corrigir a conta de Gás Fácil Distribuidora' }).filter({ visible: true }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar esta conta' }).click();
    await page.getByRole('dialog').getByLabel('Motivo').fill('lançada em dobro');
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar a conta' }).click();
    await expect(page.getByText('Conta de Gás Fácil Distribuidora cancelada.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Corrigir a conta de Gás Fácil Distribuidora' })).toHaveCount(0);
  });

  test('estoque: a contagem é às cegas e mostra a diferença depois (EST-003)', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/estoque/coca');
    await expect(page.getByText('No sistema agora')).toHaveCount(0);
    await expect(page.getByLabel('Quantidade contada')).toHaveValue('');
    await page.getByLabel('Quantidade contada').fill('4');
    await page.getByRole('button', { name: 'Salvar contagem' }).click();
    await expect(page.getByText('O sistema tinha')).toBeVisible();
    await expect(page.getByText(/Ajuste de −2 un registrado/)).toBeVisible();
  });

  test('caixa: para receber agora mostra a mesa que pediu a conta (UX-43)', async ({ page }) => {
    await entrarComo(page, 'rafael', '/caixa');
    const bloco = page.getByRole('region', { name: /Para receber agora/ });
    await expect(bloco).toContainText('Mesa 9 pediu a conta');
    await expect(bloco.getByRole('link', { name: 'Receber' })).toBeVisible();
  });

  test('início: avisos no topo e histórico leva à conta (UX-17, UX-28)', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/inicio');
    await expect(page.getByRole('region', { name: 'Precisa de atenção' }).filter({ visible: true }).getByRole('link', { name: /Conta vencida/ })).toBeVisible();
    await page.goto('/pedidos/historico');
    await expect(page.getByRole('link', { name: 'Ver a conta e imprimir o cupom' }).filter({ visible: true })).toHaveAttribute('href', /\/pedidos\/\d+\/pagamento$/);
  });
});
