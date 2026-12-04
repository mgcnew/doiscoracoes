/**
 * FOT-001: fotos da equipe e dos produtos. O aparelho reduz e corta antes de enviar, para o
 * cardápio carregar rápido no 4G; o servidor só confere o tipo e guarda.
 */

const BASE = import.meta.env.VITE_API_URL ?? '';

/** A API devolve "/fotos/…"; na demonstração a foto fica em memória (data:). */
export const enderecoDaFoto = (foto?: string | null) => (!foto ? undefined : /^(data:|blob:|https?:)/.test(foto) ? foto : `${BASE}${foto}`);

/** Enquadramento: deslocamento em fração do quadro (0 = centro) e zoom (1 = a foto cobre o quadro). */
export interface Enquadramento {
  dx: number;
  dy: number;
  zoom: number;
}

export const CENTRO: Enquadramento = { dx: 0, dy: 0, zoom: 1 };

export function carregarImagem(arquivo: File): Promise<HTMLImageElement> {
  return new Promise((ok, falha) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => {
      URL.revokeObjectURL(url);
      falha(new Error('Não deu para abrir essa imagem. Tente outra foto.'));
    };
    img.src = url;
  });
}

/** Posição e tamanho da imagem dentro de um quadro de `largura` × `altura`, já com o deslocamento limitado. */
export function posicionar(img: { width: number; height: number }, largura: number, altura: number, e: Enquadramento) {
  const escala = Math.max(largura / img.width, altura / img.height) * e.zoom;
  const w = img.width * escala;
  const h = img.height * escala;
  // A foto sempre cobre o quadro: o deslocamento para na borda.
  const limiteX = (w - largura) / 2 / largura;
  const limiteY = (h - altura) / 2 / altura;
  const dx = Math.max(-limiteX, Math.min(limiteX, e.dx));
  const dy = Math.max(-limiteY, Math.min(limiteY, e.dy));
  return { w, h, x: (largura - w) / 2 + dx * largura, y: (altura - h) / 2 + dy * altura, dx, dy };
}

/** Desenha o recorte no tamanho final e devolve o conteúdo em base64 (WebP; JPG se o navegador não fizer WebP). */
export function recortar(img: HTMLImageElement, largura: number, altura: number, e: Enquadramento): { base64: string; dataUrl: string } {
  const canvas = document.createElement('canvas');
  canvas.width = largura;
  canvas.height = altura;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este aparelho não conseguiu preparar a foto.');
  const p = posicionar(img, largura, altura, e);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, p.x, p.y, p.w, p.h);
  let dataUrl = canvas.toDataURL('image/webp', 0.85);
  if (!dataUrl.startsWith('data:image/webp')) dataUrl = canvas.toDataURL('image/jpeg', 0.86);
  return { base64: dataUrl.slice(dataUrl.indexOf(',') + 1), dataUrl };
}
