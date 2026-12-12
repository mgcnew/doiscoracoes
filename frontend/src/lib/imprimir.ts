import { preferenciasDoAparelho } from './aparelho';

/**
 * Imprime um trecho de HTML pelo navegador na bobina de 80 mm da Celark CE-01509R (203 dpi, área
 * de impressão de 72 mm) ou, se o aparelho foi marcado assim, na de 58 mm (INT-005). Usa a impressora padrão do computador; com o Chrome aberto com
 * `--kiosk-printing`, imprime sem abrir a janela de impressão (INT-003).
 *
 * Boas práticas da térmica (INT-004 g): letra sem serifa e encorpada (a fina sai clara), tudo em
 * preto puro, nada em cinza nem itálico, valores com algarismos de mesma largura e uma sobra no fim
 * para o corte não pegar a última linha. A faixa preta do destaque usa `print-color-adjust: exact`,
 * senão o Chrome não imprime o fundo.
 */
const ESTILO = `
  @page { size: 80mm auto; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { width: 80mm; padding: 2mm 4mm 12mm; font: 600 13px/1.3 Arial, Helvetica, sans-serif; color: #000; background: #fff;
    -webkit-print-color-adjust: exact; print-color-adjust: exact; overflow-wrap: anywhere; }
  h1 { font-size: 19px; font-weight: 800; margin: 0 0 2px; text-align: center; text-transform: uppercase; letter-spacing: .02em; }
  h2 { font-size: 14px; font-weight: 800; margin: 4px 0 2px; text-transform: uppercase; }
  .centro { text-align: center; }
  .forte { font-weight: 800; }
  .pequeno { font-size: 11.5px; }
  .grande { font-size: 16px; font-weight: 800; }
  .linha { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; }
  .linha > span:last-child { white-space: nowrap; font-variant-numeric: tabular-nums; text-align: right; }
  .recuo { padding-left: 4mm; }
  .obs { padding-left: 10px; font-weight: 800; }
  .aviso { border: 2px solid #000; padding: 4px; margin: 4px 0; font-weight: 800; text-align: center; }
  .destaque { background: #000; color: #fff; font-weight: 800; padding: 3px 6px; margin: 3px 0 4px; text-transform: uppercase; }
  .item { margin: 0 0 3px; }
  .total { font-size: 18px; font-weight: 800; margin: 2px 0; }
  .qr { display: flex; justify-content: center; margin: 6px 0 2px; }
  .qr svg { width: 32mm; height: 32mm; display: block; }
  hr { border: 0; border-top: 1.5px dashed #000; margin: 5px 0; }
  hr.dupla { border-top: 3px double #000; }
`;

/**
 * INT-005: bobina de 58 mm (a impressora embutida do PDV Elgin), com área de impressão de 48 mm.
 * Letra um pouco menor para caber o valor na mesma linha do item; continua encorpada.
 */
const BOBINA_58 = `
  @page { size: 58mm auto; }
  body { width: 58mm; padding: 2mm 5mm 12mm; font-size: 12px; }
  h1 { font-size: 16px; }
  h2 { font-size: 13px; }
  .pequeno { font-size: 11px; }
  .grande { font-size: 14px; }
  .total { font-size: 15px; }
  .recuo { padding-left: 3mm; }
  .qr svg { width: 26mm; height: 26mm; }
`;

/** REL-007 (e): a mesma impressão em folha A4 (ou PDF), para guardar na pasta. */
const FOLHA = `
  @page { size: A4; margin: 15mm; }
  body { width: auto; max-width: 170mm; margin: 0 auto; padding: 0; font: 500 13px/1.45 Arial, Helvetica, sans-serif; }
  h1 { font-size: 20px; text-align: left; }
  .centro { text-align: left; }
`;

export function imprimirHtml(corpo: string, titulo = 'Impressão', formato: 'bobina' | 'folha' = 'bobina'): Promise<void> {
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
    doc.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapar(titulo)}</title><style>${ESTILO}${formato === 'folha' ? FOLHA : preferenciasDoAparelho().bobina === '58' ? BOBINA_58 : ''}</style></head><body>${corpo}</body></html>`);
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
