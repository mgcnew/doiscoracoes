import { qrEmSvg } from './qr';

export interface CartaoQr {
  titulo: string;
  texto: string;
  endereco: string;
}

const escapar = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/**
 * Abre a impressão dos cartões de QR (10 × 14 cm, dois por folha A4), cada um com o título, o QR
 * e uma frase. Usa um quadro escondido da própria página, sem abrir janela nova.
 */
export function imprimirCartoesQr(cartoes: CartaoQr[], restaurante = 'Dois Corações'): void {
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>QR das mesas</title><style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, sans-serif; color: #1f1a17; }
    .grade { display: flex; flex-wrap: wrap; gap: 8mm; justify-content: center; }
    .cartao { width: 90mm; height: 128mm; border: 0.4mm dashed #b9aea8; border-radius: 4mm; padding: 8mm 7mm; display: flex; flex-direction: column; align-items: center; justify-content: space-between; text-align: center; break-inside: avoid; page-break-inside: avoid; }
    .rest { font-size: 11pt; letter-spacing: .08em; text-transform: uppercase; color: #7a1f2b; font-weight: 700; }
    .titulo { font-size: 30pt; font-weight: 800; margin: 2mm 0 0; }
    .qr svg { width: 62mm; height: 62mm; display: block; }
    .texto { font-size: 11.5pt; line-height: 1.35; margin: 0; }
  </style></head><body><div class="grade">${cartoes
    .map(
      (c) =>
        `<section class="cartao"><div><div class="rest">${escapar(restaurante)}</div><div class="titulo">${escapar(c.titulo)}</div></div><div class="qr">${qrEmSvg(c.endereco)}</div><p class="texto">${escapar(c.texto)}</p></section>`,
    )
    .join('')}</div></body></html>`;
  const quadro = document.createElement('iframe');
  quadro.setAttribute('aria-hidden', 'true');
  Object.assign(quadro.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
  document.body.appendChild(quadro);
  const doc = quadro.contentDocument;
  if (!doc) return;
  doc.open();
  doc.write(html);
  doc.close();
  // Depois de imprimir (ou cancelar), o quadro sai da página.
  quadro.contentWindow?.addEventListener('afterprint', () => setTimeout(() => quadro.remove(), 500));
  setTimeout(() => {
    quadro.contentWindow?.focus();
    quadro.contentWindow?.print();
  }, 100);
}
