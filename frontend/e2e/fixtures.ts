import { test as base, expect, type Locator, type Page } from '@playwright/test';

/** Qualquer erro de console ou exceção na página faz o teste falhar. */
export const test = base.extend<{ erros: string[] }>({
  erros: [
    async ({ page }, use) => {
      const erros: string[] = [];
      page.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
      page.on('pageerror', (e) => erros.push(e.message));
      await use(erros);
      expect(erros, 'erros no console').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/**
 * Entra como uma pessoa da equipe sem passar pelo teclado numérico.
 * Usa a mesma chave da sessão de demonstração (`services/mock/auth.ts`).
 */
export async function entrarComo(page: Page, userId: string, path: string) {
  await page.goto('/entrar');
  await page.evaluate((id) => sessionStorage.setItem('dc.demo.userId', id), userId);
  await page.goto(path);
}

/**
 * Escolhe uma opção numa lista suspensa do sistema (SelectField): abre o campo e toca na opção.
 * A lista fica num painel flutuante fora do campo, por isso a opção é procurada na página.
 */
export async function escolher(page: Page, campo: Locator, opcao: string | RegExp) {
  await campo.click();
  await page.getByRole('listbox').getByRole('option', { name: opcao }).click();
}

/** As opções de uma lista suspensa do sistema, abrindo e fechando o campo. */
export async function opcoesDe(page: Page, campo: Locator): Promise<string[]> {
  await campo.click();
  const textos = await page.getByRole('listbox').getByRole('option').allInnerTexts();
  await page.keyboard.press('Escape');
  return textos.map((t) => t.trim());
}

/** Entrada pelo nome digitado (EST-11): nome, continuar e o código no teclado da tela. */
export async function entrarDigitando(page: Page, nome: string, codigo: string) {
  await page.goto('/entrar');
  await page.getByLabel('Nome ou apelido').fill(nome);
  await page.getByRole('button', { name: 'Continuar' }).click();
  for (const d of codigo) await page.getByRole('button', { name: d, exact: true }).click();
}
