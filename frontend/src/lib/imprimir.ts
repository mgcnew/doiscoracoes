/**
 * Imprime um trecho de HTML pelo navegador, no formato de bobina de 80 mm (Celark CE-01509R,
 * 203 dpi). Usa a impressora padrão do computador; com o Chrome aberto com `--kiosk-printing`,
 * imprime sem abrir a janela de impressão (INT-003).
 */
const ESTILO = `
  @page { size: 80mm auto; margin: 2mm 3mm; }
  * { box-sizing: border-box; }
  body { margin: 0; width: 74mm; font: 12px/1.35 'Courier New', monospace; color: #000; }
  h1 { font-size: 18px; margin: 0 0 4px; text-align: center; }
  h2 { font-size: 14px; margin: 6px 0 2px; }
  .centro { text-align: center; }
  .grande { font-size: 16px; font-weight: bold; }
  .linha { display: flex; justify-content: space-between; gap: 6px; }
  .obs { padding-left: 10px; font-style: italic; }
  .aviso { border: 2px solid #000; padding: 4px; margin: 4px 0; font-weight: bold; text-align: center; }
  hr { border: 0; border-top: 1px dashed #000; margin: 5px 0; }
`;

export function imprimirHtml(corpo: string, titulo = 'Impressão'): Promise<void> {
  return new Promise((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument;
    const win = iframe.contentWindow;
    if (!doc || !win) {
      iframe.remove();
      resolve();
      return;
    }
    doc.open();
    doc.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapar(titulo)}</title><style>${ESTILO}</style></head><body>${corpo}</body></html>`);
    doc.close();
    const fim = () => {
      iframe.remove();
      resolve();
    };
    win.addEventListener('afterprint', fim, { once: true });
    // Alguns navegadores não disparam "afterprint" no modo quiosque.
    setTimeout(fim, 4000);
    win.focus();
    win.print();
  });
}

export function escapar(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
