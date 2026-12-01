import { test as base, expect, type Page } from '@playwright/test';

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
