import { test, expect, entrarComo, escolher, opcoesDe } from './fixtures';

test.describe('gestão', () => {
  test('produtos: dias de venda combinam quarta e sábado com o almoço', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/produtos');
    await page.getByRole('searchbox', { name: 'Buscar produto' }).fill('Prato do dia');
    const editar = page.getByRole('button', { name: /^(Editar )?Prato do dia/ }).first();
    const linha = page.getByRole('row', { name: /Prato do dia/ }).or(page.getByRole('listitem').filter({ hasText: 'Prato do dia' }));
    await editar.click();
    const modal = page.getByRole('dialog');
    const dias = modal.getByRole('group', { name: 'Dias de venda' });
    await expect(dias.getByRole('button', { name: 'Todos os dias' })).toHaveAttribute('aria-pressed', 'true');
    for (const name of ['Quarta', 'Sábado']) await dias.getByRole('button', { name }).click();
    await modal.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(linha).toContainText('Só almoço · Quarta e sábado');
    await editar.click();
    await expect(dias.getByRole('button', { pressed: true })).toHaveCount(2);
    await dias.getByRole('button', { name: 'Todos os dias' }).click();
    await modal.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(linha).not.toContainText('Quarta e sábado');
  });
  test('produtos: Fanta reúne os sabores, edita apenas Uva e prepara o cadastro de Guaraná', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/produtos');
    await page.getByRole('tab', { name: /Bebidas/ }).click();
    const modal = page.getByRole('dialog');
    for (const sabor of ['Laranja', 'Uva']) {
      await page.getByRole('button', { name: 'Novo produto' }).click();
      await modal.getByLabel('Nome', { exact: true }).fill('Fanta ' + sabor);
      await modal.getByLabel('Preço lata 350 ml').fill('6,00');
      await modal.getByLabel('Preço garrafa 600 ml').fill('8,00');
      await modal.getByLabel('Preço garrafa 2 l').fill('17,00');
      await modal.getByRole('button', { name: 'Cadastrar produto' }).click();
      await expect(modal).toBeHidden();
    }
    await page.getByLabel('Buscar produto').fill('Fanta Uva');
    await expect(page.getByRole('row', { name: /Fanta/ })).toHaveCount(1);
    await page.getByRole('button', { name: 'Editar Fanta', exact: true }).click();
    await expect(modal).toContainText('2 sabores · 6 variações cadastradas');
    await modal.getByRole('button', { name: 'Editar Fanta Uva' }).click();
    await modal.getByLabel('Preço garrafa 2 l').fill('18,00');
    await modal.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(modal.getByRole('region', { name: 'Uva' })).toContainText('18,00');
    await expect(modal.getByRole('region', { name: 'Laranja' })).toContainText('17,00');
    await modal.getByRole('button', { name: 'Cadastrar Guaraná' }).click();
    await expect(modal.getByLabel('Nome', { exact: true })).toHaveValue('Fanta Guaraná');
    await expect(modal.getByRole('switch', { name: 'Vende Garrafa 2 L' })).toHaveAttribute('aria-checked', 'false');
  });

  test('produtos: controla um tamanho no modal sem desligar os demais', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/produtos');
    const linha = page.getByRole('row', { name: /Calabresa/ }).first();
    await expect(linha.getByRole('switch')).toHaveCount(0);
    await linha.getByRole('button', { name: /Disponibilidade de/ }).click();
    const painel = page.getByRole('dialog');
    await painel.getByRole('switch', { name: /Média/ }).click();
    await expect(painel.getByRole('switch', { name: /Média/ })).toHaveAttribute('aria-checked', 'false');
    await expect(painel.getByRole('switch', { name: /Grande/ })).toHaveAttribute('aria-checked', 'true');
    await painel.getByRole('button', { name: 'Concluir' }).click();
    await expect(linha).toContainText('1 de 2 disponíveis');
  });

  test('produtos: desligar, desfazer e salvar preço', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/produtos');
    await page.getByRole('tab', { name: /Bebidas/ }).click();
    const coca = page.getByRole('switch', { name: 'Disponível no cardápio: Coca-Cola 2 L' });
    await coca.click();
    await expect(coca).toHaveAttribute('aria-checked', 'false');
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect(coca).toHaveAttribute('aria-checked', 'true');

    // O preço se muda no painel do produto.
    await page.getByRole('button', { name: 'Editar Coca-Cola 2 L' }).filter({ visible: true }).first().click();
    const painel = page.getByRole('dialog');
    await painel.getByLabel('Preço', { exact: true }).fill('15,50');
    await painel.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByRole('row', { name: /Coca-Cola 2 L/ })).toContainText('R$ 15,50');
  });

  test('produtos: pizza com preço por tamanho e produto novo', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/produtos');
    await expect(page.getByRole('row', { name: /Calabresa/ })).toContainText(/Média\s*R\$ 49,90/);
    await expect(page.getByRole('row', { name: /Calabresa/ })).toContainText(/Grande\s*R\$ 64,90/);

    await page.getByRole('button', { name: 'Novo produto' }).click();
    await page.getByRole('button', { name: 'Com tamanhos' }).click();
    await page.getByLabel('Nome').fill('Bacon com milho');
    // CAR-003 (d): cada tamanho com "vende"; ligado sem preço avisa.
    await page.getByLabel('Preço grande').fill('68,90');
    await page.getByRole('button', { name: 'Cadastrar produto' }).click();
    await expect(page.getByRole('alert')).toContainText('Preço média: informe o valor ou desligue "Vende" neste tamanho.');
    await page.getByRole('switch', { name: 'Vende Média' }).click();
    await expect(page.getByRole('region', { name: 'O que o cliente pode escolher' })).toContainText('Bordas: Borda de catupiry, Borda de cheddar.');
    await page.getByRole('button', { name: 'Cadastrar produto' }).click();
    await expect(page.getByRole('row', { name: /Bacon com milho/ })).toContainText('R$ 68,90');
  });

  test('produtos: ao editar, troca a categoria e passa de preço único a pizza por tamanho', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/produtos');
    await page.getByRole('tab', { name: /Refeições/ }).click();
    await page.getByRole('button', { name: 'Editar Marmitex grande' }).filter({ visible: true }).first().click();
    const painel = page.getByRole('dialog');
    await escolher(page, painel.getByLabel('Categoria'), 'Pizzas');
    await painel.getByRole('button', { name: 'Com tamanhos' }).click();
    await expect(painel.getByText('Passa a ter um preço por tamanho: preencha abaixo. Os pedidos antigos não mudam.')).toBeVisible();
    await painel.getByLabel('Preço média').fill('39,90');
    await painel.getByLabel('Preço grande').fill('54,90');
    await painel.getByRole('button', { name: 'Salvar alterações' }).click();
    await page.getByRole('tab', { name: /Pizzas/ }).click();
    await expect(page.getByRole('row', { name: /Marmitex grande/ })).toContainText(/Média\s*R\$ 39,90/);
  });

  test('produtos: cada categoria com os seus tamanhos; marmita sem meio a meio (CAT-001)', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/produtos');
    await page.getByRole('button', { name: 'Categorias e tamanhos' }).click();
    await page.getByRole('button', { name: 'Tamanhos de Refeições' }).click();
    const janela = page.getByRole('dialog');
    await expect(janela.getByRole('checkbox', { name: 'Individual' })).toBeChecked();
    await expect(janela.getByRole('checkbox', { name: 'Reforçada' })).toBeChecked();
    await expect(janela.getByRole('checkbox', { name: 'Média' })).not.toBeChecked();
    await janela.getByRole('button', { name: 'Salvar' }).click();
    await expect(janela).toBeHidden();

    await page.getByRole('button', { name: 'Produtos', exact: true }).click();
    await page.getByRole('button', { name: 'Novo produto' }).click();
    const form = page.getByRole('dialog');
    await escolher(page, form.getByLabel('Categoria'), 'Refeições');
    await form.getByRole('button', { name: 'Com tamanhos' }).click();
    // Só os tamanhos do almoço; sem meio a meio nem borda.
    await expect(form.getByLabel('Preço individual')).toBeVisible();
    await expect(form.getByLabel('Preço média')).toHaveCount(0);
    await expect(form.getByRole('region', { name: 'O que o cliente pode escolher' })).toHaveCount(0);
    await form.getByLabel('Nome').fill('Marmita de carne');
    await form.getByLabel('Preço individual').fill('24,90');
    await form.getByLabel('Preço reforçada').fill('30,90');
    await form.getByRole('button', { name: 'Cadastrar produto' }).click();
    await page.getByRole('tab', { name: /Refeições/ }).click();
    await expect(page.getByRole('row', { name: /Marmita de carne/ })).toContainText(/Individual\s*R\$ 24,90/);
  });

  test('promoções: pausar e salvar rascunho', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/promocoes');
    const campanhas = page.getByRole('region', { name: 'Campanhas' }).getByRole('listitem');
    await expect(campanhas).toHaveCount(3);
    await page.getByRole('switch', { name: /Promoção ativa: Calabresa grande/ }).click();
    await expect(campanhas.filter({ hasText: 'Calabresa grande' })).toContainText('Pausada');

    // A promoção nova abre num painel (PRC-004).
    await page.getByRole('button', { name: 'Nova promoção' }).click();
    const form = page.getByRole('dialog');
    await form.getByLabel('Texto do destaque').fill('Marguerita média por R$ 44,90');
    await escolher(page, form.getByLabel('Produto', { exact: true }), /Marguerita.*Média/);
    await form.getByLabel('Preço na promoção').fill('60,00');
    await form.getByRole('button', { name: 'Salvar rascunho' }).click();
    await expect(form.getByRole('alert')).toContainText('menor que o preço normal');
    await form.getByLabel('Preço na promoção').fill('44,90');
    await form.getByRole('button', { name: 'Salvar rascunho' }).click();
    await expect(campanhas).toHaveCount(4);
    await expect(campanhas.filter({ hasText: 'Marguerita média por R$ 44,90' })).toContainText('Rascunho');
  });

  test('promoções: o mesmo desconto em mais de um produto', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/promocoes');
    await page.getByRole('button', { name: 'Nova promoção' }).click();
    const form = page.getByRole('dialog');
    await form.getByLabel('Texto do destaque').fill('Pizzas grandes com 10%');
    await form.getByRole('button', { name: 'Desconto em %' }).click();
    await form.getByLabel('Produto', { exact: true }).fill('margue');
    await expect(page.getByRole('option', { name: /Calabresa/ })).toHaveCount(0);
    await page.getByRole('option', { name: /Marguerita.*Grande/ }).click();
    for (const nome of ['Das (opcional)', 'Até']) {
      const campo = form.getByLabel(nome, { exact: true });
      await expect(campo).toHaveAttribute('type', 'time');
      await campo.evaluate((input: HTMLInputElement) => {
        input.showPicker = () => { input.dataset.abriu = 'sim'; };
      });
      await campo.click();
      await expect(campo).toHaveAttribute('data-abriu', 'sim');
    }
    await form.getByLabel('Das (opcional)').fill('11:30');
    await form.getByLabel('Até', { exact: true }).fill('14:15');
    await escolher(page, form.getByLabel('Adicionar outro produto'), /Calabresa.*todos os tamanhos/);
    const lista = form.getByRole('list', { name: 'Produtos da promoção' }).getByRole('listitem');
    await expect(lista).toHaveCount(2);
    await form.getByLabel('Desconto (%)').fill('10');
    await expect(lista.filter({ hasText: 'Calabresa' })).toContainText('→');
    // Tirar um e pôr de volta: a lista acompanha.
    await form.getByRole('button', { name: /Tirar Calabresa/ }).click();
    await expect(lista).toHaveCount(1);
    await escolher(page, form.getByLabel('Adicionar outro produto'), /Calabresa.*todos os tamanhos/);
    await form.getByRole('button', { name: 'Ativar promoção' }).click();
    const linha = page.getByRole('region', { name: 'Campanhas' }).getByRole('listitem').filter({ hasText: 'Pizzas grandes com 10%' });
    await expect(linha).toContainText('Marguerita');
    await expect(linha).toContainText('Calabresa, todos os tamanhos');
    await linha.getByRole('button', { name: 'Editar' }).click();
    await expect(page.getByRole('dialog').getByRole('list', { name: 'Produtos da promoção' }).getByRole('listitem')).toHaveCount(2);
    await expect(form.getByLabel('Das (opcional)')).toHaveValue('11:30');
    await expect(form.getByLabel('Até', { exact: true })).toHaveValue('14:15');
  });

  test('promoções: só divulgação com link para uma categoria (PRM-001)', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/promocoes');
    await page.getByRole('button', { name: 'Nova promoção' }).click();
    const form = page.getByRole('dialog');
    await form.getByLabel('Texto do destaque').fill('Quarta da feijoada');
    await form.getByRole('button', { name: 'Só divulgação' }).click();
    await expect(form.getByLabel('Preço na promoção')).toBeHidden();
    await form.getByRole('button', { name: 'Dias da semana' }).click();
    await form.getByRole('button', { name: 'Qua', exact: true }).click();
    await escolher(page, form.getByLabel('Ao tocar no cardápio, levar para'), 'Uma categoria');
    await form.getByRole('button', { name: 'Ativar promoção' }).click();
    await expect(form.getByRole('alert')).toContainText('Escolha a categoria');
    await escolher(page, form.getByLabel('Categoria', { exact: true }), 'Refeições');
    await form.getByRole('button', { name: 'Ativar promoção' }).click();
    await expect(page.getByRole('region', { name: 'Campanhas' }).getByRole('listitem').filter({ hasText: 'Quarta da feijoada' })).toContainText('Só divulgação');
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
    await expect(page.getByText('Teste Silva cadastrado.')).toBeVisible();
    // A lista é uma tabela; o cliente abre no painel.
    await page.getByRole('button', { name: 'Abrir Teste Silva' }).click();
    await expect(page.getByRole('heading', { name: 'Teste Silva' })).toBeVisible();
    await expect(page.getByRole('note')).toContainText('Só Pix');
    await expect(page.getByRole('dialog').getByText('sem cebola').first()).toBeVisible();
  });

  test('funcionários: adiantamento em aberto, atalho de consumo e cadastro', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/funcionarios');
    await page.getByRole('complementary', { name: 'Lista de funcionários' }).getByRole('button', { name: /Paulo Henrique/ }).click();
    const ficha = page.getByRole('region', { name: 'Ficha de Paulo Henrique' });
    await ficha.getByRole('group', { name: 'Seções da ficha' }).getByRole('button', { name: /Adiantamentos/ }).click();
    await expect(ficha.getByText('Em aberto').locator('..')).toContainText('R$ 50,00');
    // C-Q14: consumo é pedido de balcão pelo preço do cardápio; o atalho abre o Novo pedido com ele.
    await expect(ficha.getByRole('link', { name: 'Registrar consumo' })).toHaveAttribute('href', '/pedidos/novo?consumo=paulo');

    await ficha.getByRole('button', { name: 'Registrar adiantamento' }).click();
    const dialog = page.getByRole('dialog', { name: 'Adiantamento para Paulo' });
    await dialog.getByLabel('Valor').fill('20,00');
    await dialog.getByLabel('Motivo').fill('vale em dinheiro');
    await dialog.getByRole('button', { name: 'Registrar', exact: true }).click();
    await expect(page.getByText('Adiantamento registrado.')).toBeVisible();

    await page.getByRole('button', { name: 'Cadastrar funcionário' }).click();
    expect(await opcoesDe(page, page.getByRole('dialog').getByLabel('Função'))).toHaveLength(8);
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
    await page.getByRole('button', { name: 'Mês passado' }).click();
    await expect(page.getByText('R$ 109.525,90').first()).toBeVisible();

    await page.goto('/pedidos/historico');
    await expect(page.getByText('8 pedidos mostrados de 97 no dia')).toBeVisible();
  });

  test('relatórios: cada venda do período, com busca, filtros, cancelados e por produto (REL-007)', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/relatorios');
    // A aba Vendas abre no resumo; a lista e o por produto ficam em botões à parte.
    await expect(page.getByRole('heading', { name: 'Recebido por forma de pagamento' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Vendas do período' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Venda por venda' }).click();
    await expect(page.getByRole('heading', { name: 'Recebido por forma de pagamento' })).toHaveCount(0);
    const vendas = page.getByRole('list', { name: 'Vendas', exact: true });
    await expect(vendas.getByRole('listitem')).toHaveCount(4);
    // Busca pelo cliente e abre os itens.
    await page.getByLabel('Buscar por número ou cliente').fill('luciana');
    await expect(vendas.getByRole('listitem')).toHaveCount(1);
    await vendas.getByRole('button', { name: /#1052/ }).click();
    await expect(vendas.getByText('1× Pizza G portuguesa')).toBeVisible();
    await expect(vendas.getByText('Taxa de entrega')).toBeVisible();
    // A mesa é uma conta só, com os dois pedidos.
    await page.getByLabel('Buscar por número ou cliente').fill('');
    await escolher(page, page.getByLabel('Onde'), 'Mesa');
    await expect(vendas.getByRole('listitem')).toHaveCount(1);
    await expect(vendas.getByText('#1049, #1050')).toBeVisible();
    await page.getByText(/Mostrar cancelados e recusados/).click();
    await expect(page.getByRole('list', { name: 'Cancelados e recusados' })).toContainText('Nenhum cancelado');
    await escolher(page, page.getByLabel('Onde'), 'Todos');
    await expect(page.getByRole('list', { name: 'Cancelados e recusados' })).toContainText('Cancelado: Cliente desistiu');
    await page.getByRole('button', { name: 'Por produto' }).click();
    await expect(page.getByRole('heading', { name: 'Mais vendidos' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Vendido por produto' }).getByRole('row', { name: /Mussarela/ })).toContainText('1,5');
    // Outras datas: o período aparece no botão.
    await page.getByRole('button', { name: 'Outras datas' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Últimos 7 dias' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ver relatório' }).click();
    await expect(page.getByRole('button', { name: / a / , pressed: true })).toBeVisible();
  });

  test('relatórios: um caixa aberto, com o que entrou, o que saiu e cada lançamento (REL-007 e)', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/relatorios');
    await page.getByRole('button', { name: 'Caixa', exact: true }).click();
    await page.getByRole('button', { name: /Abrir o caixa de Juliana/ }).filter({ visible: true }).first().click();
    const caixa = page.getByRole('dialog');
    await expect(caixa).toContainText('Caixa do dia de Juliana');
    await expect(caixa.getByRole('region', { name: 'Entrou' })).toContainText('Vendas em dinheiro');
    await expect(caixa.getByRole('region', { name: 'Saiu' })).toContainText('Sangria');
    await expect(caixa.getByRole('region', { name: 'Conferência' })).toContainText('Faltou R$ 6,00');
    await expect(caixa.getByRole('region', { name: 'Fora da gaveta' })).toContainText('Pix');
    await expect(caixa.getByRole('region', { name: 'Lançamentos' })).toContainText('Para o cofre · Valdeci');
    await expect(caixa.getByRole('button', { name: 'Imprimir na bobina' })).toBeVisible();
    await expect(caixa.getByRole('button', { name: 'Imprimir em folha ou PDF' })).toBeVisible();
  });

  test('relatórios: cada entrega, quem levou e busca pelo cliente ou número (REL-007 f)', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/relatorios');
    await page.getByRole('button', { name: 'Entregadores', exact: true }).click();
    const entregas = page.getByRole('list', { name: 'Entregas', exact: true });
    await expect(entregas.getByRole('listitem')).toHaveCount(3);
    // Quem levou o pedido da Andreia: voltou com o Marcos e saiu com o Diego.
    await page.getByLabel('Buscar pelo cliente ou número do pedido').fill('andreia');
    await expect(entregas.getByRole('listitem')).toHaveCount(1);
    await expect(entregas).toContainText('Marcos → Diego');
    await entregas.getByRole('button', { name: /#1044/ }).click();
    await expect(page.getByRole('list', { name: 'História da entrega #1044' })).toContainText('Voltou da rua sem entregar: cliente não atendeu (Marcos)');
    // Pelo número do cupom.
    await page.getByLabel('Buscar pelo cliente ou número do pedido').fill('1052');
    await expect(entregas).toContainText('Luciana Moraes');
    // Tocar no entregador mostra só as entregas dele.
    await page.getByLabel('Buscar pelo cliente ou número do pedido').fill('');
    await page.getByRole('button', { name: 'Diego', exact: true }).filter({ visible: true }).first().click();
    await expect(entregas.locator(':scope > li')).toHaveCount(2);
  });

  test('relatórios: logs com filtros e 50 por página (LOG-001)', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/relatorios');
    await page.getByRole('button', { name: 'Logs', exact: true }).click();
    await page.getByRole('button', { name: 'Mês passado' }).click();
    await page.getByRole('button', { name: 'Este mês' }).click();
    await page.getByRole('button', { name: 'Outras datas' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Últimos 7 dias' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ver relatório' }).click();
    const registros = page.getByRole('list', { name: 'Registros' });
    await expect(registros.locator(':scope > li')).toHaveCount(50);
    const paginas = page.getByRole('navigation', { name: 'Páginas dos logs' });
    await expect(paginas).toContainText('Mostrando 1 a 50 de');
    await paginas.getByRole('button', { name: 'Próxima' }).click();
    await expect(paginas).toContainText('Página 2 de 2');
    // Filtro por pessoa volta à primeira página.
    await escolher(page, page.getByLabel('Quem fez'), 'Rafael');
    await expect(paginas).toContainText('Página 1 de 1');
    await expect(registros.locator(':scope > li').first()).toContainText('Rafael');
    await escolher(page, page.getByLabel('Quem fez'), 'Todos');
    await page.getByText(/Só com motivo ou autorização/).click();
    await expect(registros.locator(':scope > li').first()).toContainText(/Cliente desistiu|autorizado por Valdeci/);
    await page.getByText(/Só com motivo ou autorização/).click();
    // Busca e o detalhe do que mudou.
    await page.getByLabel('Buscar nos logs').fill('calabresa');
    await expect(registros.locator(':scope > li').first()).toContainText('mudou os preços de Calabresa');
    await registros.getByRole('button', { name: /mudou os preços de Calabresa/ }).first().click();
    await expect(registros.getByRole('row', { name: /preço/ }).first()).toContainText('R$ 68,90');
  });

  test('configurações: painel de cartões por grupo e as outras seções do grupo dentro da seção (CFG-002)', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/configuracoes');
    const painel = page.getByRole('navigation', { name: 'Seções das configurações' });
    await expect(painel.getByRole('region', { name: 'Vendas' })).toContainText('Faixas de distância, o valor de cada uma');
    await painel.getByRole('button', { name: /^Taxa de entrega/ }).click();
    await expect(page.getByRole('heading', { name: 'Taxa de entrega' })).toBeVisible();
    await expect(painel).toHaveCount(0);
    // As outras seções de Vendas ficam no alto; trocar não precisa voltar ao painel.
    await page.getByRole('navigation', { name: 'Seções de Vendas' }).getByRole('button', { name: /^Taxa de serviço/ }).click();
    await expect(page.getByRole('heading', { name: 'Taxa de serviço' })).toBeVisible();
    await page.getByRole('button', { name: 'Configurações', exact: true }).click();
    await expect(painel).toBeVisible();
  });

  test('configurações: formato e lugares de cada mesa (MES-003)', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/configuracoes?secao=salao');
    const desenho = page.getByRole('region', { name: 'Desenho das mesas' });
    await escolher(page, desenho.getByLabel('Formato da mesa 2'), 'Redonda');
    await escolher(page, desenho.getByLabel('Lugares da mesa 2'), '2 lugares');
    await expect(page.getByRole('status').filter({ hasText: 'Alterações não salvas' })).toBeVisible();
    // Voltar ao padrão desfaz a pendência.
    await escolher(page, desenho.getByLabel('Formato da mesa 2'), 'Quadrada');
    await escolher(page, desenho.getByLabel('Lugares da mesa 2'), '4 lugares');
    await expect(page.getByRole('status').filter({ hasText: 'Tudo salvo' })).toBeVisible();
    await escolher(page, desenho.getByLabel('Formato da mesa 2'), 'Retangular');
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Tudo salvo' })).toBeVisible();
  });

  test('configurações: taxa de entrega inválida é recusada e o valor salvo continua ao voltar', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/configuracoes');
    // As seções ficam num menu lateral (botões), não em abas.
    // CFG-002: o painel de cartões; dentro de uma seção, "← Configurações" volta a ele.
    const secao = async (nome: string) => {
      const voltar = page.getByRole('button', { name: 'Configurações', exact: true });
      if (await voltar.isVisible()) await voltar.click();
      await page.getByRole('navigation', { name: 'Seções das configurações' }).getByRole('button', { name: new RegExp(`^${nome}`) }).first().click();
    };
    await secao('Horários');
    const segunda = page.getByRole('switch', { name: 'Noite de Segunda' });
    await expect(segunda).toHaveAttribute('aria-checked', 'false');
    await segunda.click();
    // Cada seção salva a sua parte.
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('Tudo salvo')).toBeVisible();

    await secao('Taxa de entrega');
    const taxa = page.getByRole('group', { name: 'Faixa 2' }).getByLabel('Taxa');
    await taxa.fill('abc');
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('Use valores em reais nas faixas, como 6,00.').first()).toBeVisible();
    await taxa.fill('9,90');
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('Use valores em reais nas faixas, como 6,00.')).toHaveCount(0);

    await page.getByRole('link', { name: 'Relatórios' }).filter({ visible: true }).first().click();
    await page.getByRole('link', { name: 'Configurações' }).filter({ visible: true }).first().click();
    await secao('Taxa de entrega');
    await expect(page.getByRole('group', { name: 'Faixa 2' }).getByLabel('Taxa')).toHaveValue('9,90');
    await secao('Horários');
    await expect(page.getByRole('switch', { name: 'Noite de Segunda' })).toHaveAttribute('aria-checked', 'true');
  });
});
