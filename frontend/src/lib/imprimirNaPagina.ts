/**
 * INT-006 (a): imprime um trecho de HTML pela própria página, sem quadro escondido. O Chrome do
 * Android imprime a página inteira quando se pede a impressão de um quadro (iframe); aqui o trecho
 * entra na página só durante a impressão e todo o resto some do papel.
 *
 * `css` vale dentro de `.dc-imp` (o trecho); `pagina` é a regra `@page` (tamanho e margem do papel).
 */
export function imprimirNaPagina({ corpo, css, pagina, titulo }: { corpo: string; css: string; pagina: string; titulo: string }): Promise<void> {
  return new Promise((resolve) => {
    // Um trecho que ficou de uma impressão anterior (sem "afterprint") sai antes do novo.
    document.querySelectorAll('.dc-imp, style[data-dc-imp]').forEach((e) => e.remove());
    const area = document.createElement('div');
    area.className = 'dc-imp';
    area.setAttribute('aria-hidden', 'true');
    area.innerHTML = corpo;
    const estilo = document.createElement('style');
    estilo.dataset.dcImp = '';
    estilo.textContent = `
      @media screen { .dc-imp { display: none !important; } }
      @media print {
        ${pagina}
        html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; min-height: 0 !important; }
        body > *:not(.dc-imp) { display: none !important; }
        ${css}
      }`;
    document.head.appendChild(estilo);
    document.body.appendChild(area);
    const tituloAntes = document.title;
    document.title = titulo;
    let feito = false;
    const fim = () => {
      if (feito) return;
      feito = true;
      window.removeEventListener('afterprint', fim);
      area.remove();
      estilo.remove();
      document.title = tituloAntes;
      resolve();
    };
    window.addEventListener('afterprint', fim);
    // No modo quiosque o "afterprint" pode não vir; o trecho sai da página assim mesmo. No Android a
    // janela de impressão segue aberta depois do print() e ainda lê a página: lá, só o "afterprint"
    // (ou a próxima impressão) tira o trecho.
    const android = /android/i.test(navigator.userAgent);
    if (!android) setTimeout(fim, 4000);
    window.print();
    // No Android o print() não espera a janela: quem chamou segue (o aviso na tela, a próxima ação).
    if (android) resolve();
  });
}
