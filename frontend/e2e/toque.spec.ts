import { test, expect, entrarComo } from './fixtures';

test('sino único no topo mantém ações e histórico sem cobrir o envio', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await entrarComo(page, 'rafael', '/pedidos/novo?mesa=7');
  const sino = page.getByRole('button', { name: 'Abrir avisos (2)' });
  await expect(sino).toHaveCount(1);
  await page.getByLabel('Buscar produto').fill('coca');
  await page.getByRole('button', { name: 'Adicionar Coca-Cola 2 L' }).tap();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(sino).toBeInViewport();
  expect((await sino.boundingBox())?.y).toBeLessThan(60);
  await sino.tap();
  const painel = page.getByRole('region', { name: 'Avisos', exact: true });
  await expect(painel).toContainText('Mesa 9 pediu a conta');
  await painel.getByRole('button', { name: 'Recolher avisos' }).tap();
  await expect(painel).toBeHidden();
  await sino.tap();
  await painel.getByRole('button', { name: 'Histórico e outros avisos' }).tap();
  await expect(page.getByRole('dialog', { name: 'Avisos' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Enviar para preparo/ }).last().tap();
  await expect(page.getByText('Deseja imprimir a comanda?')).toBeVisible();
});

test('rascunho da mesa sobrevive à queda de conexão e só envia após confirmação', async ({ page, context }) => {
  await entrarComo(page, 'paulo', '/pedidos/novo?mesa=7');
  await page.getByLabel('Buscar produto').fill('2*coca');
  await page.getByRole('button', { name: 'Adicionar Coca-Cola 2 L' }).tap();
  await context.setOffline(true);
  await expect(page.getByText(/envio de pedidos pausado/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sem conexão' })).toBeDisabled();
  await context.setOffline(false);
  await expect(page.getByText(/envio de pedidos pausado/)).toHaveCount(0);
  await expect(page.getByRole('link', { name: /2 itens · ver comanda/ })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Retomar pedido' }).tap();
  await expect(page.getByRole('link', { name: /2 itens · ver comanda/ })).toBeVisible();
  await page.getByRole('button', { name: /Enviar para preparo/ }).last().tap();
  await page.getByRole('button', { name: 'Não imprimir' }).tap();
  await page.reload();
  await expect(page.getByLabel('Buscar produto')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retomar pedido' })).toHaveCount(0);
});

test('rascunho com envio incerto exige conferência e fica isolado por usuário e mesa', async ({ page }) => {
  await entrarComo(page, 'paulo', '/pedidos/novo?mesa=7');
  await page.getByLabel('Buscar produto').fill('2*coca');
  await page.getByRole('button', { name: 'Adicionar Coca-Cola 2 L' }).tap();
  await page.evaluate(() => {
    const chave = Object.keys(sessionStorage).find(k => k.startsWith('dc.rascunho.'));
    if (!chave) throw new Error('Rascunho ausente');
    const dados = JSON.parse(sessionStorage.getItem(chave) ?? '{}');
    sessionStorage.setItem(chave, JSON.stringify({ ...dados, pendente: true }));
  });
  for (const [user, mesa] of [['paulo', 8], ['valdeci', 7]] as const) {
    await entrarComo(page, user, '/pedidos/novo?mesa=' + mesa);
    await expect(page.getByLabel('Buscar produto')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await entrarComo(page, 'paulo', '/pedidos/novo?mesa=7');
  await page.getByRole('button', { name: 'Retomar pedido' }).tap();
  await expect(page.getByRole('dialog', { name: 'Envio sem confirmação' })).toBeVisible();
  await page.getByRole('button', { name: /Já conferi/ }).tap();
  await expect(page.getByRole('button', { name: /Enviar para preparo/ }).last()).toBeEnabled();
});

test('rascunho de acréscimo continua na comanda e pode ser descartado', async ({ page }) => {
  await entrarComo(page, 'paulo', '/mesas/7');
  await page.getByRole('button', { name: 'Adicionar itens' }).tap();
  await page.getByRole('button', { name: 'Bebidas', exact: true }).tap();
  await page.getByRole('button', { name: 'Adicionar Coca-Cola 2 L' }).tap();
  await page.reload();
  await page.getByRole('button', { name: 'Retomar pedido' }).tap();
  await expect(page.getByRole('button', { name: 'Enviar 1 item para a cozinha' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Descartar rascunho' }).tap();
  await expect(page.getByRole('button', { name: 'Enviar 1 item para a cozinha' })).toHaveCount(0);
});

test('rodada pelo mapa da mesa, ajuste de quantidade e repetição para revisão', async ({ page }) => {
  await entrarComo(page, 'paulo', '/mesas');
  await page.getByRole('link', { name: 'Adicionar itens à mesa 7', exact: true }).tap();
  await expect(page).toHaveURL(/novo\?mesa=7/);
  await page.getByRole('button', { name: 'Escolher mesa, atual 7' }).tap();
  await page.getByRole('dialog').getByRole('button', { name: /^Mesa 7\b/ }).tap();
  await page.getByLabel('Buscar produto').fill('3*coca');
  await page.getByRole('button', { name: 'Adicionar Coca-Cola 2 L' }).tap();
  await page.getByRole('button', { name: 'Bebidas', exact: true }).tap();
  await page.getByRole('button', { name: 'Diminuir Coca-Cola 2 L' }).tap();
  await expect(page.getByRole('link', { name: /2 itens · ver comanda/ })).toBeVisible();
  await page.getByRole('button', { name: /Enviar para preparo/ }).last().tap();
  await page.getByRole('button', { name: 'Não imprimir' }).tap();
  await page.getByRole('button', { name: 'Outro pedido' }).tap();
  await page.getByRole('button', { name: 'Repetir rodada da mesa 7' }).tap();
  await expect(page.getByRole('link', { name: /2 itens · ver comanda/ })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('atalho central abre novo pedido e preserva o lançamento em andamento', async ({ page }) => {
  const barra = page.getByRole('navigation', { name: 'Navegação principal' }).filter({ visible: true });
  for (const [id, path] of [['valdeci', '/inicio'], ['rafael', '/caixa'], ['paulo', '/mesas']] as const) {
    await entrarComo(page, id, path);
    const novo = barra.getByRole('link', { name: 'Novo pedido' });
    await expect(novo).toBeVisible();
    const box = await novo.boundingBox();
    const viewport = page.viewportSize();
    if (!box || !viewport) throw new Error('Não foi possível medir o atalho na tela.');
    expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThan(2);
    await novo.tap();
    await expect(page).toHaveURL(/\/pedidos\/novo$/);
    await expect(barra.locator('[aria-current="page"]')).toHaveCount(1);
    await page.getByLabel('Buscar produto').fill('10*coca');
    await novo.tap();
    await expect(page.getByLabel('Buscar produto')).toHaveValue('10*coca');
  }
  await entrarComo(page, 'marcos', '/entregador');
  await expect(barra).toBeVisible();
  await expect(barra.getByRole('link', { name: 'Novo pedido' })).toHaveCount(0);
});

/**
 * Em telas de toque (`pointer: coarse`, Pixel 7 emulado), botões, abas, rádios
 * e links `.tap` têm no mínimo 44 px de altura (regra em `src/index.css`).
 * Os interruptores usam área de toque invisível e ficam fora da medida.
 */
const TELAS: Array<[pessoa: string, rota: string]> = [
  ['', '/entrar'],
  ['', '/cardapio'],
  ['valdeci', '/inicio'],
  ['valdeci', '/pedidos'],
  ['valdeci', '/pedidos/novo'],
  ['paulo', '/mesas/7'],
  ['rafael', '/caixa'],
  ['valdeci', '/financeiro'],
  ['valdeci', '/estoque'],
  ['marcos', '/entregador'],
];

for (const [pessoa, rota] of TELAS) {
  test(`${rota}: alvos de toque com pelo menos 44 px`, async ({ page }) => {
    if (pessoa) await entrarComo(page, pessoa, rota);
    else await page.goto(rota);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), 'emulação de toque ativa').toBe(true);
    const medidos = await page.evaluate(() => document.querySelectorAll("button:not([role='switch']), a.tap, [role='tab'], [role='radio']").length);
    expect(medidos).toBeGreaterThan(0);
    const pequenos = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("button:not([role='switch']), a.tap, [role='tab'], [role='radio']")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
        })
        .filter((el) => el.getBoundingClientRect().height < 43.5)
        .map((el) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}" ${Math.round(el.getBoundingClientRect().height)} px`),
    );
    expect(pequenos).toEqual([]);
  });
}
