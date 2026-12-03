import { test, expect, entrarComo } from './fixtures';

test.describe('gestão', () => {
  test('produtos: desligar, desfazer e salvar preço', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/produtos');
    await page.getByRole('tab', { name: /Bebidas/ }).click();
    const coca = page.getByRole('switch', { name: 'Disponível no cardápio: Coca-Cola 2 L' });
    await coca.click();
    await expect(coca).toHaveAttribute('aria-checked', 'false');
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect(coca).toHaveAttribute('aria-checked', 'true');

    await page.getByLabel('Preço', { exact: true }).fill('15,50');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByRole('row', { name: /Coca-Cola 2 L/ })).toContainText('R$ 15,50');
  });

  test('produtos: pizza com preço por tamanho e produto novo', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/produtos');
    await expect(page.getByRole('row', { name: /Calabresa/ })).toContainText(/Média\s*R\$ 49,90/);
    await expect(page.getByRole('row', { name: /Calabresa/ })).toContainText(/Grande\s*R\$ 64,90/);

    await page.getByRole('button', { name: 'Novo produto' }).click();
    await page.getByRole('button', { name: 'Pizza, por tamanho' }).click();
    await page.getByLabel('Nome').fill('Bacon com milho');
    await page.getByLabel('Preço grande').fill('68,90');
    await page.getByRole('button', { name: 'Cadastrar produto' }).click();
    await expect(page.getByRole('row', { name: /Bacon com milho/ })).toContainText('R$ 68,90');
  });

  test('promoções: pausar e salvar rascunho', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/promocoes');
    await expect(page.locator('article')).toHaveCount(3);
    await page.getByRole('switch', { name: /Promoção ativa: Calabresa grande/ }).click();
    await expect(page.locator('article', { hasText: 'Calabresa grande' })).toContainText('Pausada');
    await page.getByLabel('Texto do destaque').fill('Marguerita média por R$ 44,90');
    await page.getByLabel('Produto', { exact: true }).selectOption({ label: 'Marguerita, Média' });
    await page.getByLabel('Preço na promoção').fill('60,00');
    await page.getByRole('button', { name: 'Salvar rascunho' }).click();
    await expect(page.getByRole('alert')).toContainText('menor que o preço normal');
    await page.getByLabel('Preço na promoção').fill('44,90');
    await page.getByRole('button', { name: 'Salvar rascunho' }).click();
    await expect(page.locator('article')).toHaveCount(4);
    await expect(page.locator('article').first()).toContainText('Rascunho');
  });

  test('clientes: cadastrar com restrição', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/clientes');
    await page.getByRole('button', { name: 'Cadastrar cliente' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Nome').fill('Teste Silva');
    await dialog.getByLabel('Telefone').fill('(35) 99999-1234');
    await dialog.getByLabel(/Preferências/).fill('sem cebola, Pix');
    await dialog.getByLabel(/Restrição de atendimento/).fill('Só Pix');
    await dialog.getByRole('button', { name: 'Cadastrar cliente' }).click();
    await expect(page.getByRole('heading', { name: 'Teste Silva' })).toBeVisible();
    await expect(page.getByRole('note')).toContainText('Só Pix');
    await expect(page.getByText('sem cebola')).toBeVisible();
  });

  test('funcionários: vale, acerto e cadastro', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/funcionarios');
    const saldo = page.getByText('Saldo pendente').locator('..');
    await expect(saldo).toContainText('R$ 86,00');
    await page.getByRole('button', { name: 'Registrar vale' }).click();
    await page.getByRole('dialog').getByLabel('Valor').fill('20,00');
    await page.getByRole('dialog').getByRole('button', { name: 'Registrar', exact: true }).click();
    await expect(saldo).toContainText('R$ 106,00');
    await page.getByRole('button', { name: 'Fazer acerto' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Registrar desconto/ }).click();
    await expect(saldo).toContainText('R$ 0,00');

    await page.getByRole('button', { name: 'Cadastrar funcionário' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Função').locator('option')).toHaveCount(7);
    await dialog.getByLabel('Nome completo').fill('Ana Teste Lima');
    await dialog.getByRole('button', { name: 'Cadastrar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Ana Teste Lima' })).toBeVisible();
  });

  test('permissões por pessoa: alteração não salva e salvar', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/permissoes');
    await page.getByRole('region', { name: 'Equipe' }).getByRole('button', { name: /Rafael Lima/ }).click();
    const salvar = page.getByRole('button', { name: /Salvar alterações de Rafael Lima/ });
    await expect(salvar).toBeDisabled();
    await expect(page.getByRole('switch', { name: 'Abrir, movimentar e fechar o próprio turno' })).toBeDisabled();
    await page.getByRole('switch', { name: 'Dar desconto em pedido' }).click();
    await expect(page.getByText('1 alteração não salva')).toBeVisible();
    await salvar.click();
    await expect(salvar).toBeDisabled();
    await expect(page.getByText(/Sem alterações/)).toBeVisible();
  });

  test('permissões: cadastrar mostra o código uma vez; a última conta com acesso total fica protegida', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/permissoes');
    await page.getByRole('button', { name: 'Cadastrar pessoa' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Nome').fill('Ana Teste');
    await dialog.getByLabel('Cargo que aparece na tela').fill('Garçonete');
    await dialog.getByRole('button', { name: 'Cadastrar', exact: true }).click();
    await expect(page.getByLabel('Código provisório')).toHaveText(/^\d{4}$/);
    await page.getByRole('button', { name: 'Já anotei' }).click();
    await expect(page.getByRole('heading', { name: 'Ana Teste' })).toBeVisible();

    // Vanessa sai; Valdeci passa a ser a última conta com acesso total.
    await page.getByRole('region', { name: 'Equipe' }).getByRole('button', { name: /Vanessa/ }).click();
    await page.getByRole('button', { name: 'Desativar acesso' }).click();
    await page.getByRole('dialog').getByLabel('Motivo').fill('teste');
    await page.getByRole('dialog').getByRole('button', { name: 'Desativar', exact: true }).click();
    await page.getByRole('region', { name: 'Equipe' }).getByRole('button', { name: /Valdeci/ }).click();
    await page.getByRole('button', { name: 'Desativar acesso' }).click();
    await page.getByRole('dialog').getByLabel('Motivo').fill('teste');
    await page.getByRole('dialog').getByRole('button', { name: 'Desativar', exact: true }).click();
    await expect(page.getByRole('dialog').getByText(/última conta com acesso total/)).toBeVisible();
  });

  test('relatórios: troca de período e histórico do dia', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/relatorios');
    await expect(page.getByText('R$ 29.544,90').first()).toBeVisible();
    await page.getByRole('button', { name: 'Novembro' }).click();
    await expect(page.getByText('R$ 109.525,90').first()).toBeVisible();

    await page.goto('/pedidos/historico');
    await expect(page.getByText('8 pedidos mostrados de 97 no dia')).toBeVisible();
  });

  test('configurações: taxa de entrega inválida é recusada e o valor salvo continua ao voltar', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/configuracoes');
    const segunda = page.getByRole('switch', { name: 'Noite de Segunda' });
    await expect(segunda).toHaveAttribute('aria-checked', 'false');
    await segunda.click();

    await page.getByRole('tab', { name: 'Entrega' }).click();
    const taxa = page.getByLabel('Por km excedente');
    await taxa.fill('abc');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByText('Confira a taxa de entrega: use valores como 8,00 e distâncias como 3.')).toBeVisible();
    await taxa.fill('2,50');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByText('Confira a taxa de entrega')).toHaveCount(0);

    await page.getByRole('link', { name: 'Relatórios' }).filter({ visible: true }).first().click();
    await page.getByRole('link', { name: 'Configurações' }).filter({ visible: true }).first().click();
    await page.getByRole('tab', { name: 'Entrega' }).click();
    await expect(page.getByLabel('Por km excedente')).toHaveValue('2,50');
    await page.getByRole('tab', { name: 'Horários' }).click();
    await expect(page.getByRole('switch', { name: 'Noite de Segunda' })).toHaveAttribute('aria-checked', 'true');
  });
});
