import { qrEmSvg } from './qr';
import { imprimirNaPagina } from './imprimirNaPagina';

export interface CartaoQr {
  titulo: string;
  texto: string;
  endereco: string;
}

const escapar = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/**
 * Abre a impressão dos cartões de QR (10 × 14 cm, dois por folha A4), cada um com o título, o QR
 * e uma frase. Pela própria página (INT-006 a), que também funciona no Android.
 */
export function imprimirCartoesQr(cartoes: CartaoQr[], restaurante = 'Dois Corações'): void {
  void imprimirNaPagina({
    titulo: 'QR das mesas',
    pagina: '@page { size: A4; margin: 12mm; }',
    css: `
      .dc-imp, .dc-imp * { box-sizing: border-box; }
      .dc-imp { margin: 0; font-family: system-ui, sans-serif; color: #1f1a17; background: #fff; }
      .dc-imp .grade { display: flex; flex-wrap: wrap; gap: 8mm; justify-content: center; }
      .dc-imp .cartao { width: 90mm; height: 128mm; border: 0.4mm dashed #b9aea8; border-radius: 4mm; padding: 8mm 7mm; display: flex; flex-direction: column; align-items: center; justify-content: space-between; text-align: center; break-inside: avoid; page-break-inside: avoid; }
      .dc-imp .rest { font-size: 11pt; letter-spacing: .08em; text-transform: uppercase; color: #7a1f2b; font-weight: 700; }
      .dc-imp .titulo { font-size: 30pt; font-weight: 800; margin: 2mm 0 0; }
      .dc-imp .qr svg { width: 62mm; height: 62mm; display: block; }
      .dc-imp .texto { font-size: 11.5pt; line-height: 1.35; margin: 0; }
    `,
    corpo: `<div class="grade">${cartoes
      .map(
        (c) =>
          `<section class="cartao"><div><div class="rest">${escapar(restaurante)}</div><div class="titulo">${escapar(c.titulo)}</div></div><div class="qr">${qrEmSvg(c.endereco)}</div><p class="texto">${escapar(c.texto)}</p></section>`,
      )
      .join('')}</div>`,
  });
}
