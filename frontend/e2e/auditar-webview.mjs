// Execute com a prévia de demonstração em 127.0.0.1:4188. Não usa a API real.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const rotas = [...readFileSync(new URL('./responsivo.spec.ts', import.meta.url), 'utf8')
  .matchAll(/\['(\w*)', '(\/[^']*)'\]/g)];
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const [width, height] of [[1280, 680], [1024, 600]]) {
    const page = await browser.newPage({
      viewport: { width, height }, hasTouch: true,
      userAgent: 'Mozilla/5.0 (Linux; Android 10; wv) Chrome/80.0.3987.99 DoisCoracoesAndroid/0.3',
    });
    page.on('pageerror', e => { console.error(e.message); process.exitCode = 1; });
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
      ? route.continue() : route.abort());
    await page.goto('http://127.0.0.1:4188/entrar');
    let total = 0, colados = 0, largas = 0;
    for (const [, pessoa, rota] of rotas) {
      await page.evaluate(id => {
        sessionStorage.clear();
        if (id) sessionStorage.setItem('dc.demo.userId', id);
      }, pessoa);
      await page.goto('http://127.0.0.1:4188'+rota);
      await page.locator('h1').first().waitFor({ timeout: 5000 });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(120);
      const auditoria = await page.evaluate(async () => {
        const paineis = [...document.querySelectorAll('[class*="gap-"]')]
          .filter(el => getComputedStyle(el).display.endsWith('flex') && el.getClientRects().length);
        const medidas = paineis.map(el => {
          const css = getComputedStyle(el);
          return { el, x: parseFloat(css.columnGap), y: parseFloat(css.rowGap), coluna: css.flexDirection==='column' };
        });
        // WebView 80 informa gap no CSS calculado, mas não o aplica no flex.
        const original = window.getComputedStyle;
        const lacunas = new Map(paineis.map(el => {
          const css = original(el);
          return [el,{columnGap:css.columnGap,rowGap:css.rowGap}];
        }));
        window.getComputedStyle = (el, pseudo) => {
          const css = original(el,pseudo);
          return lacunas.has(el) ? new Proxy(css, {get: (alvo,k) => lacunas.get(el)[k] ?? alvo[k]}) : css;
        };
        for (const el of paineis) el.style.setProperty('gap','0','important');
        window.dispatchEvent(new Event('resize'));
        await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)));
        window.getComputedStyle = original;
        let pares = 0;
        const erros = [];
        for (const { el, x, y, coluna } of medidas) {
          const itens = [...el.childNodes].filter(no => {
            if (no.nodeType === 3) return no.textContent.trim();
            if (no.nodeType !== 1) return false;
            return !['absolute','fixed'].includes(getComputedStyle(no).position);
          }).filter((no, i, lista) => no.nodeType !== 3 || lista[i-1]?.nodeType !== 3).map(no => {
            if (no.nodeType === 1) return no.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(no);
            // O navegador agrupa os nós de uma frase interpolada em um item flex.
            let fim = no;
            while (fim.nextSibling?.nodeType === 3) fim = fim.nextSibling;
            range.setEndAfter(fim);
            return range.getBoundingClientRect();
          }).filter(r => r.width && r.height);
          for (let i = 1; i < itens.length; i++) {
            const a = itens[i-1], b = itens[i];
            const vertical = coluna || b.left < a.right-1;
            const esperado = vertical ? y : x;
            if (!(esperado > 0)) continue;
            pares++;
            const real = vertical ? Math.max(b.top-a.bottom, a.top-b.bottom) : b.left-a.right;
            if (real < 1) erros.push([el.tagName,el.textContent.trim().slice(0,22),Math.round(real),esperado,el.className,vertical]);
          }
        }
        return { pares, erros, largura: document.documentElement.scrollWidth-innerWidth };
      });
      total += auditoria.pares;
      colados += auditoria.erros.length;
      if (auditoria.largura > 0) largas++;
      if (auditoria.erros.length || auditoria.largura > 0)
        console.log(width,rota,auditoria.largura,auditoria.erros.length,JSON.stringify(auditoria.erros.slice(0,2)));
    }
    console.log({width,rotas:rotas.length,total,colados,largas});
    await page.close();
  }
} finally { await browser.close(); }
