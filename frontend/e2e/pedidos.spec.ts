import type { Page } from '@playwright/test';
import { test, expect, entrarComo, escolher } from './fixtures';

test('venda rápida com bebidas abre pagamento e conclui ao quitar', async ({ page }) => {
  await entrarComo(page, 'valdeci', '/pedidos/novo?balcao=1');
  await page.getByRole('button', { name: 'Bebidas', exact: true }).click();
  await page.getByRole('button', { name: 'Adicionar Coca-Cola 2 L' }).click();
  await page.getByRole('button', { name: /Adicionar Guaraná/ }).first().click();
  await expect(page.getByRole('button', { name: 'Receber depois' })).toBeVisible();
  await page.getByRole('button', { name: 'Receber agora' }).click();
  await page.getByRole('button', { name: /Registrar .* em dinheiro/ }).click();
  await expect(page.getByText('Deseja imprimir o cupom não fiscal?')).toBeVisible();
  await page.getByRole('button', { name: 'Não imprimir' }).click();
  await expect(page.getByText(/Venda concluída/)).toBeVisible();
});

test('cupom do delivery pronto inclui endereço', async ({ page }) => {
  await entrarComo(page, 'valdeci', '/pedidos');
  await page.evaluate(() => {
    window.print = () => {
      document.body.dataset.via = document.querySelector('.dc-imp')?.textContent ?? '';
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  await page.getByRole('button', { name: 'Imprimir cupom não fiscal' }).first().click();
  await expect(page.locator('body')).toHaveAttribute('data-via', /Rua das Palmeiras, 58/);
});

test('novo pedido: multiplicador por toque, Enter e montagem de pizza', async ({ page }) => {
  await entrarComo(page, 'valdeci', '/pedidos/novo?balcao=1');
  const busca = page.getByLabel('Buscar produto');
  const carrinho = page.getByRole('complementary', { name: 'Comanda' });
  await busca.fill('10*coca');
  await page.getByRole('button', { name: 'Adicionar Coca-Cola 2 L' }).click();
  await expect(carrinho.getByText('10', { exact: true })).toBeVisible();
  await busca.fill('2 * coca');
  await busca.press('Enter');
  await expect(carrinho.getByText('12', { exact: true })).toBeVisible();
  await busca.fill('3*calabresa');
  await page.getByRole('button', { name: 'Adicionar Pizza G calabresa' }).click();
  await page.getByRole('button', { name: /Adicionar 3 pizzas/ }).click();
  await expect(carrinho.getByText('3', { exact: true })).toBeVisible();
});

test('novo pedido: busca apenas pelo nome, sem ingredientes', async ({ page }) => {
  await entrarComo(page, 'valdeci', '/pedidos/novo');
  const lista = page.getByLabel('Sabores e produtos');
  await page.getByLabel('Buscar produto').fill('MUSSARELA');
  await expect(lista).toContainText(/mussarela/i);
  await expect(lista).not.toContainText(/portuguesa|marguerita|quatro queijos/i);
  await page.getByLabel('Buscar produto').fill('calabresa');
  await expect(lista).toContainText(/calabresa/i);
  await page.getByLabel('Buscar produto').fill('guarana');
  await expect(lista).toContainText(/guaraná/i);
});

test('novo pedido: oferece impressão depois de registrar e inclui bebidas', async ({ page }) => {
  await entrarComo(page, 'valdeci', '/pedidos/novo');
  await page.evaluate(() => {
    window.print = () => {
      document.body.dataset.via = document.querySelector('.dc-imp')?.textContent ?? '';
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  await page.getByRole('button', { name: 'Balcão', exact: true }).click();
  await expect(page.getByText('Vai para a fila de preparo').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Receber agora' })).toHaveCount(0);
  await expect(page.getByLabel('Imprimir comanda')).toHaveCount(0);
  await page.getByRole('button', { name: /Enviar para preparo/ }).click();
  await expect(page.getByText('Deseja imprimir a comanda?')).toBeVisible();
  await expect(page.locator('body')).not.toHaveAttribute('data-via', /.+/);
  await page.getByRole('button', { name: 'Imprimir', exact: true }).click();
  await expect(page.getByText(/Impressão solicitada/)).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-via', /Guaraná/i);
  await page.getByRole('button', { name: 'Outro pedido' }).click();
  await expect(page.getByLabel('Buscar produto')).toBeVisible();
});

/**
 * FID-002: no simulado a Luciana já tem álbum, e a primeira visita comemora o adesivo mais
 * novo; o teste confere a comemoração e segue para o cardápio.
 */
async function abrirCardapio(page: Page) {
  await page.goto('/cardapio');
  const comemoracao = page.getByRole('dialog', { name: 'Adesivo novo!' });
  await expect(comemoracao).toContainText('Azeitona sapeca entrou no seu álbum.');
  await comemoracao.getByRole('button', { name: 'Continuar' }).click();
  await expect(comemoracao).toBeHidden();
}

test.describe('pedidos', () => {
  test('cardápio do cliente: frete em reais sem distância no carrinho', async ({ page }) => {
    await abrirCardapio(page);
    const mais = page.getByRole('region', { name: 'Mais pedidos' });
    await mais.getByRole('button', { name: 'Adicionar Coca-Cola 2 L' }).or(mais.getByRole('button', { name: /Coca-Cola 2 L: 1 no carrinho/ })).click();
    await page.getByRole('button', { name: /Ver carrinho/ }).click();
    const taxa = page.getByText('Taxa de entrega', { exact: true });
    await expect(taxa).toBeVisible();
    await expect(taxa.locator('..')).toHaveText(/^Taxa de entrega\s*R\$\s*[\d.]+,\d{2}$/);
    await expect(page.locator('body')).not.toContainText(/\d\s*km\b|distância da rota/i);
  });

  test('recusar com motivo leva o pedido ao histórico', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/pedidos');
    const card = page.locator('article', { hasText: '#1051' });
    await card.getByRole('button', { name: 'Recusar', exact: true }).click();
    const dialog = page.getByRole('dialog');
    // As listas são do tema do sistema: o campo mostra o escolhido e a opção se toca na lista.
    await expect(dialog.getByLabel('Motivo')).toHaveText('Endereço fora da área de entrega');
    await escolher(page, dialog.getByLabel('Motivo'), 'Pedido duplicado');
    await dialog.getByRole('button', { name: 'Recusar pedido' }).click();
    await expect(page.locator('article', { hasText: '#1051' })).toHaveCount(0);

    await page.getByRole('link', { name: /Histórico/ }).first().click();
    await page.getByRole('button', { name: '#1051' }).click();
    await expect(page.getByText('Recusado: pedido duplicado')).toBeVisible();
  });

  test('novo pedido: mesas ocupadas do design e delivery da Luciana', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/pedidos/novo');
    for (const n of [2, 3, 7]) await expect(page.getByRole('button', { name: `Mesa ${n}, ocupada` })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mesa 5', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Delivery', exact: true }).click();
    await expect(page.getByText('Luciana Moraes, (35) 99812-4470')).toBeVisible();
    await expect(page.getByText('Taxa calculada pela rota: R$ 8,00')).toBeVisible();
    // PED-004: sem a forma de pagamento combinada, o delivery não sai.
    await page.getByRole('button', { name: /Enviar para preparo/ }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Escolha como o cliente vai pagar.' }).first()).toBeVisible();
    await page.getByRole('group', { name: 'Como o cliente vai pagar' }).getByRole('button', { name: 'Dinheiro' }).click();
    await page.getByLabel('Troco para (opcional)').fill('100,00');
    await page.getByRole('button', { name: /Enviar para preparo/ }).click();
    await expect(page.getByText('#1053 registrado')).toBeVisible();
    await page.getByRole('button', { name: 'Não imprimir' }).click();
    await expect(page.getByText('Sem impressão.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver pedidos' })).toBeVisible();
  });

  test('novo pedido: marmita com tamanho entra direto, sem montar pizza (CAT-001)', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/pedidos/novo');
    await page.getByLabel('Buscar produto').fill('marmita de frango');
    await page.getByRole('button', { name: 'Adicionar Marmita de frango, Reforçada' }).click();
    await expect(page.getByRole('dialog', { name: 'Montar pizza' })).toHaveCount(0);
    const comanda = page.getByRole('complementary', { name: 'Comanda' });
    await expect(comanda.getByText('Marmita de frango, Reforçada')).toBeVisible();
    await expect(comanda.getByText('R$ 28,90').first()).toBeVisible();
  });

  test('novo pedido: pizza meio a meio com borda (C-Q13)', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/pedidos/novo');
    await page.getByRole('button', { name: 'Adicionar Pizza G calabresa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Montar pizza' });
    await dialog.getByText('Meio a meio').click();
    // PRC-005: o sabor se acha digitando.
    await dialog.getByLabel('Outra metade').fill('muss');
    await page.getByRole('option', { name: 'Mussarela' }).click();
    await escolher(page, dialog.getByLabel('Borda'), 'Borda de catupiry · R$ 10,00');
    // Vale o sabor mais caro (calabresa R$ 64,90) mais a borda.
    await expect(dialog.getByRole('button', { name: /Adicionar à comanda · R\$ 74,90/ })).toBeVisible();
    await dialog.getByRole('button', { name: /Adicionar à comanda/ }).click();
    const comanda = page.getByRole('complementary', { name: 'Comanda' });
    await expect(comanda.getByText('meio Calabresa e meio Mussarela, Grande + Borda de catupiry')).toBeVisible();
    await expect(comanda.getByText('R$ 74,90').first()).toBeVisible();
  });

  test('visão em tabela: filtro por etapa, ordem por total e a escolha fica no aparelho', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/pedidos');
    await page.getByRole('group', { name: 'Forma de ver os pedidos' }).getByRole('button', { name: 'Tabela' }).click();
    const tabela = page.getByRole('table');
    // Por etapa: o que aguarda confirmação vem primeiro.
    await expect(tabela.locator('tbody tr').first()).toContainText('#1051');
    await page.getByRole('group', { name: 'Filtrar por etapa' }).getByRole('button', { name: /^Pronto/ }).click();
    await expect(tabela.locator('tbody tr')).toHaveCount(2);
    await expect(tabela.getByRole('button', { name: 'Retirado pelo cliente' })).toBeVisible();
    await page.getByRole('group', { name: 'Filtrar por etapa' }).getByRole('button', { name: /^Todas as etapas/ }).click();
    await tabela.getByRole('button', { name: 'Total' }).click();
    await expect(tabela.locator('tbody tr').first()).toContainText('R$ 146,50');
    await page.reload();
    await expect(page.getByRole('table')).toBeVisible();
  });

  test('delivery na rua: "Entregue" pergunta como o cliente pagou e conclui (FIN-048)', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/pedidos');
    const naRua = page.getByRole('region', { name: 'Em entrega' });
    await naRua.locator('article', { hasText: '#1044' }).getByRole('button', { name: 'Entregue' }).click();
    const dialog = page.getByRole('dialog', { name: 'Pedido #1044 entregue' });
    await dialog.getByText('Pix na maquininha').click();
    const pessoal = dialog.getByRole('checkbox', { name: 'Pix na conta do entregador' });
    await expect(pessoal).not.toBeChecked();
    await dialog.getByText('Pix na conta do entregador').click();
    await expect(dialog.getByText(/Fica pendente até o entregador repassar/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Recebido R$ 88,00' }).click();
    await expect(page.getByText('Pedido #1044 entregue e concluído.')).toBeVisible();
    await expect(naRua.locator('article', { hasText: '#1044' })).toHaveCount(0);
  });

  test('delivery na rua que voltou sem entregar volta para Pronto, com o motivo (ENT-003)', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/pedidos');
    const card = page.getByRole('region', { name: 'Em entrega' }).locator('article', { hasText: '#1047' });
    await card.getByRole('button', { name: 'Mais opções' }).click();
    await card.getByRole('button', { name: 'Voltou sem entregar' }).click();
    const dialog = page.getByRole('dialog', { name: 'Pedido #1047 voltou sem entregar' });
    await dialog.getByRole('button', { name: 'Cliente não atendeu' }).click();
    await dialog.getByRole('button', { name: 'Registrar a volta' }).click();
    await expect(page.getByText('Pedido #1047 voltou e está em Pronto.')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Pronto' }).locator('article', { hasText: '#1047' })).toBeVisible();
  });

  test('mesa 7: adicionar item soma no total da mesa', async ({ page }) => {
    await entrarComo(page, 'paulo', '/mesas');
    await expect(page.getByRole('button', { name: /^Mesa \d+/ })).toHaveCount(12);
    await expect(page.getByRole('button', { name: 'Mesa 9, pediu a conta' })).toBeVisible();
    await page.getByRole('button', { name: 'Mesa 7, ocupada, R$ 146,50' }).click();
    await expect(page).toHaveURL(/\/mesas\/7$/);

    await page.getByRole('button', { name: 'Adicionar itens' }).click();
    // O Novo pedido abre nas pizzas; a bebida fica na sua categoria.
    await page.getByRole('button', { name: 'Bebidas', exact: true }).click();
    await page.getByRole('button', { name: 'Adicionar Coca-Cola 2 L' }).click();
    await page.getByRole('button', { name: /Voltar para a mesa com 1 item novo/ }).click();
    await page.getByRole('button', { name: 'Enviar 1 item para a cozinha' }).click();
    await expect(page.getByText('Itens da mesa 7 enviados.')).toBeVisible();
    await expect(page.getByText('R$ 160,50')).toBeVisible();
  });

  test('cardápio do cliente: faz o pedido com o endereço e o telefone do design', async ({ page }) => {
    await abrirCardapio(page);
    await expect(page.getByText('R$ 54,90').first()).toBeVisible();
    await page.getByRole('button', { name: /Ver carrinho/ }).click();
    await expect(page.getByText('Rua Tiradentes, 1.120')).toBeVisible();
    await page.getByRole('button', { name: 'Fazer pedido, R$ 94,90' }).click();
    await expect(page.getByText(/Pedido #1053/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ligar para o restaurante, (35) 3221-4080' })).toHaveAttribute('href', 'tel:3532214080');
  });

  test('cardápio do cliente: monta a pizza meio a meio com borda, adicional e observação, e altera no carrinho', async ({ page }) => {
    await abrirCardapio(page);
    await page.getByRole('button', { name: 'Escolher o tamanho de Calabresa' }).click();
    const painel = page.getByRole('dialog');
    await painel.getByRole('button', { name: 'Adicionar' }).click();
    await expect(painel.getByRole('alert')).toHaveText('Escolha o tamanho.');
    await painel.locator('label').filter({ hasText: /^Tradicional/ }).click();
    await painel.getByRole('button', { name: 'Meio a meio' }).click();
    await painel.locator('label').filter({ hasText: /^Portuguesa/ }).click();
    // CAR-006: a borda padrão já vem marcada. CAR-004: adicionais por busca, com sugestões.
    await expect(painel.getByRole('list', { name: 'Borda escolhidos' })).toContainText('Borda de catupiry');
    await painel.getByRole('combobox', { name: 'Adicionais' }).fill('bac');
    await painel.getByRole('option', { name: /Bacon/ }).click();
    await expect(painel.getByRole('list', { name: 'Adicionais escolhidos' })).toContainText('Bacon');
    await painel.getByLabel('Observação').fill('sem cebola');
    // Meio a meio pelo sabor mais caro (Portuguesa 72,90) + borda 12,00 + bacon 6,00.
    await painel.getByRole('button', { name: 'Adicionar · R$ 90,90' }).click();
    await expect(page.getByRole('button', { name: 'Calabresa: 1 no carrinho, escolher tamanho' })).toBeVisible();

    await page.getByRole('button', { name: /Ver carrinho/ }).click();
    const nome = 'Meio Calabresa e meio Portuguesa, Tradicional + Borda de catupiry, Bacon';
    await expect(page.getByText(nome)).toBeVisible();
    await expect(page.getByText('Obs.: sem cebola')).toBeVisible();
    await page.getByRole('button', { name: `Alterar ${nome}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Inteira' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Salvar · R$ 72,90' }).click();
    await expect(page.getByText('Calabresa, Tradicional + Borda de catupiry, Bacon')).toBeVisible();

    // Portuguesa 72,90 + Coca 14,00 do carrinho de exemplo + a calabresa montada.
    await page.getByRole('button', { name: 'Fazer pedido, R$ 167,80' }).click();
    await expect(page.getByText(/Pedido #\d+/)).toBeVisible();
  });

  test('cardápio do cliente: item de preço único com − e + no cartão', async ({ page }) => {
    await abrirCardapio(page);
    await page.getByRole('button', { name: 'Bebidas', exact: true }).click();
    await page.getByRole('button', { name: 'Mais um Coca-Cola 2 L' }).click();
    await page.getByRole('button', { name: 'Um a menos de Coca-Cola 2 L' }).click();
    await page.getByRole('button', { name: 'Tirar Coca-Cola 2 L' }).click();
    // A Coca também está no "Mais pedidos": o botão do cartão da categoria é o último.
    await expect(page.getByRole('button', { name: 'Adicionar Coca-Cola 2 L' }).last()).toBeVisible();
  });

  test('cardápio do cliente: mais pedidos, favoritos e o pedido em Pedidos (CAR-004)', async ({ page }) => {
    await abrirCardapio(page);
    const mais = page.getByRole('region', { name: 'Mais pedidos' });
    await expect(mais.getByRole('listitem')).toHaveCount(5);
    await expect(mais.getByRole('listitem').first()).toContainText('Calabresa');
    await mais.getByRole('button', { name: 'Adicionar Coca-Cola 2 L' }).or(mais.getByRole('button', { name: /Coca-Cola 2 L: 1 no carrinho/ })).click();

    await page.getByRole('button', { name: 'Favoritar Mussarela' }).click();
    await page.getByRole('navigation', { name: 'Cardápio' }).getByRole('button', { name: 'Favoritos' }).click();
    await expect(page.getByRole('heading', { name: 'Favoritos' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver Mussarela' })).toBeVisible();

    await page.getByRole('navigation', { name: 'Cardápio' }).getByRole('button', { name: 'Cardápio' }).click();
    await page.getByRole('button', { name: /Ver carrinho/ }).click();
    await page.getByRole('button', { name: /^Fazer pedido/ }).click();
    // FID-004: o adesivo vale desde já e comemora em cima da tela do pedido.
    await expect(page.getByRole('heading', { name: 'Adesivo novo!' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver no álbum' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByRole('heading', { name: /^Obrigado, .+! Pedido #\d+ enviado$/ })).toBeVisible();
    await page.getByRole('button', { name: 'Seus pedidos' }).click();
    await expect(page.getByRole('heading', { name: 'Seus pedidos' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Acompanhar' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Cardápio' }).getByLabel('1 em andamento')).toBeVisible();
    // O que foi pedido saiu do carrinho; aberto pela aba Pedidos, não agradece de novo.
    await page.getByRole('navigation', { name: 'Cardápio' }).getByRole('button', { name: 'Cardápio' }).click();
    await expect(page.getByRole('button', { name: /Ver carrinho/ })).toHaveCount(0);
  });

  test('cardápio do cliente: busca em todo o cardápio, sem acento (CAR-004)', async ({ page }) => {
    await abrirCardapio(page);
    const busca = page.getByRole('searchbox', { name: 'Buscar no cardápio' });
    await busca.fill('catupiri');
    await expect(page.getByText('Nada com "catupiri".')).toBeVisible();
    await busca.fill('CATUPIRY');
    await expect(page.getByRole('region', { name: 'Resultados da busca' })).toContainText('Frango com catupiry');
    await busca.fill('gelada');
    await expect(page.getByText('1 resultado para "gelada"')).toBeVisible();
    await page.getByRole('button', { name: 'Limpar a busca' }).click();
    await expect(page.getByRole('region', { name: 'Mais pedidos' })).toBeVisible();
  });

  test('cardápio do cliente: álbum com selos, adesivos e troféus (FID-001)', async ({ page }) => {
    await abrirCardapio(page);
    await page.getByRole('navigation', { name: 'Cardápio' }).getByRole('button', { name: 'Álbum' }).click();
    await expect(page.getByRole('heading', { name: 'Álbum de Luciana' })).toBeVisible();
    await expect(page.getByText('selos nos últimos 12 meses')).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Adesivos colecionados' })).toHaveAttribute('aria-valuenow', '7');
    await expect(page.getByRole('img', { name: 'Queijo puxa-puxa' })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Adesivo ainda não encontrado' })).toHaveCount(17);
    // FID-002: datas especiais; o Dia do Cliente ganho e o Natal liberado na demonstração.
    await expect(page.getByRole('img', { name: 'Dia do Cliente' })).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: 'Natal' })).toContainText('Liberado até');
    await expect(page.getByRole('listitem').filter({ hasText: 'Fiel da casa' })).toContainText('Conquistado');
    await expect(page.getByRole('listitem').filter({ hasText: 'Explorador' })).toContainText('3 de 5');
  });

  test('cardápio do cliente: carrossel de promoções leva ao produto ou à categoria (PRM-001)', async ({ page }) => {
    await abrirCardapio(page);
    const carrossel = page.getByRole('region', { name: 'Promoções' });
    await expect(carrossel.getByRole('group')).toHaveCount(2);
    await carrossel.getByRole('button', { name: /Calabresa Tradicional por R\$ 54,90\. Pedir agora/ }).click();
    await expect(page.getByRole('dialog', { name: 'Calabresa' })).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click();
    await carrossel.getByRole('button', { name: 'Ir para a promoção 2' }).click();
    await carrossel.getByRole('button', { name: /Almoço caseiro todo dia\. Ver opções/ }).click();
    await expect(page.getByRole('group', { name: 'Categorias' }).getByRole('button', { name: /Refeições/ })).toHaveAttribute('aria-pressed', 'true');
  });

  test('QR da mesa: monta a pizza no mesmo painel do cardápio', async ({ page }) => {
    await page.goto('/mesa/demo-mesa-3');
    await page.getByRole('button', { name: 'Escolher o tamanho de Frango com catupiry' }).click();
    const painel = page.getByRole('dialog');
    await painel.locator('label').filter({ hasText: /^Broto/ }).click();
    await painel.getByRole('combobox', { name: 'Borda' }).fill('ched');
    await painel.getByRole('option', { name: /Borda de cheddar/ }).click();
    await painel.getByRole('button', { name: 'Adicionar · R$ 57,90' }).click();
    await expect(page.getByRole('button', { name: 'Frango com catupiry: 1 no carrinho, escolher tamanho' })).toBeVisible();
  });

  test('receber pagamento: parcial, desfazer, serviço removido, troco e fechar a mesa', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/pedidos/1049/pagamento');
    await expect(page.getByText('Taxa de serviço (10%)')).toBeVisible();
    await expect(page.getByText('Falta receber R$ 81,15')).toBeVisible();

    // Desfazer o Pix do design: a conta volta a dever tudo e o Pix fica riscado.
    await page.getByRole('button', { name: 'Desfazer Pix R$ 80,00' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Motivo').fill('lançado na mesa errada');
    await dialog.getByRole('button', { name: 'Desfazer pagamento' }).click();
    await expect(page.getByText('Falta receber R$ 161,15')).toBeVisible();

    await page.getByRole('button', { name: 'Remover a pedido do cliente' }).click();
    await page.getByRole('dialog').getByLabel('Motivo').fill('cliente pediu');
    await page.getByRole('dialog').getByRole('button', { name: 'Remover taxa' }).click();
    await expect(page.getByText('Falta receber R$ 146,50')).toBeVisible();

    await page.getByLabel('Cliente entregou').fill('150,00');
    await expect(page.getByText('Troco a devolver')).toBeVisible();
    await page.getByRole('button', { name: 'Registrar R$ 146,50 em dinheiro' }).click();
    await expect(page.getByText('Conta quitada')).toBeVisible();
    await page.getByRole('button', { name: 'Fechar a conta da mesa 7' }).click();
    await expect(page.getByRole('heading', { name: 'Mesa 7 paga' })).toBeVisible();
    await expect(page.getByText(/R\$ 146,50 em dinheiro entrou no caixa/)).toBeVisible();
  });
});

test.describe('lote 2 da auditoria', () => {
  test('garçom: total com serviço, mesa pediu a conta e pedido pronto no mapa (MES-002)', async ({ page }) => {
    await entrarComo(page, 'paulo', '/mesas');
    await expect(page.getByRole('button', { name: /Mesa 3, ocupada.*pronto para servir/ })).toBeVisible();
    // MES-003: tempo de ocupação e "chamou o garçom" pelo QR, em texto além da cor.
    await expect(page.getByRole('button', { name: /Mesa 5, ocupada.*aberta há .*chamou o garçom/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Mesa 5,/ })).toContainText('Chamou');
    await page.getByRole('button', { name: /^Mesa 7, ocupada/ }).click();
    await expect(page.getByText('Com o serviço')).toBeVisible();
    await expect(page.getByText('R$ 161,15')).toBeVisible();
    await page.getByRole('button', { name: 'Mesa pediu a conta' }).click();
    await expect(page.getByText('Mesa 7 marcada: pediu a conta.')).toBeVisible();
    await page.getByRole('link', { name: 'Voltar para mesas' }).click();
    await expect(page.getByRole('button', { name: /Mesa 7, pediu a conta/ })).toBeVisible();
  });

  test('cozinha: bebidas não aparecem (PED-005)', async ({ page }) => {
    await entrarComo(page, 'valdeci', '/cozinha');
    await expect(page.getByText('Pizza G quatro queijos')).toBeVisible();
    await expect(page.getByText('Cerveja 600 ml')).toHaveCount(0);
    await expect(page.getByText('Suco de laranja')).toHaveCount(0);
  });
});
