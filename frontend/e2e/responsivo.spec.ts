import { test, expect, entrarComo } from './fixtures';

/** As 30 rotas da auditoria, com a pessoa que tem acesso a cada uma. */
const ROTAS: Array<[pessoa: string, rota: string]> = [
  ['', '/entrar'],
  ['', '/cardapio'],
  ['valdeci', '/cozinha'],
  ['valdeci', '/inicio'],
  ['valdeci', '/pedidos'],
  ['valdeci', '/pedidos/novo'],
  ['valdeci', '/pedidos/historico'],
  ['valdeci', '/pedidos/1049/pagamento'],
  ['paulo', '/mesas'],
  ['paulo', '/mesas/7'],
  ['rafael', '/caixa'],
  ['valdeci', '/entregas'],
  ['marcos', '/entregador'],
  ['marcos', '/entregador/acerto'],
  ['valdeci', '/financeiro'],
  ['valdeci', '/financeiro/contas'],
  ['valdeci', '/compras'],
  ['valdeci', '/compras/nota-fiscal'],
  ['valdeci', '/estoque'],
  ['valdeci', '/estoque/coca'],
  ['valdeci', '/funcionarios'],
  ['valdeci', '/produtos'],
  ['valdeci', '/promocoes'],
  ['valdeci', '/clientes'],
  ['valdeci', '/permissoes'],
  ['valdeci', '/relatorios'],
  ['valdeci', '/configuracoes'],
  ['valdeci', '/design-system'],
  ['valdeci', '/rota-que-nao-existe'],
  ['marcos', '/financeiro'],
];

const LARGURAS = [1440, 1024, 768, 390];

for (const largura of LARGURAS) {
  test.describe(`${largura} px`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    for (const [pessoa, rota] of ROTAS) {
      test(`${rota}${pessoa ? ` (${pessoa})` : ''}: título e sem rolagem horizontal`, async ({ page }) => {
        if (pessoa) await entrarComo(page, pessoa, rota);
        else await page.goto(rota);
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
        const largo = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(largo, 'a página não pode rolar na horizontal').toBeLessThanOrEqual(0);
      });
    }
  });
}
