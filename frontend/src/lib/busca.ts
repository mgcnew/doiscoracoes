/** Para comparar: sem acento, sem maiúsculas e sem pontuação nem espaços ("Coca-Cola 2 L" → "cocacola2l"). */
export const chaveDeBusca = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/**
 * Cada palavra digitada precisa aparecer no texto, ignorando acento, maiúsculas e pontuação:
 * "coca 2l", "COCA-COLA" e "guarana" acham "Coca-Cola 2 L" e "Guaraná 2 L".
 */
export function combina(texto: string, busca: string): boolean {
  const palavras = busca.split(/\s+/).map(chaveDeBusca).filter(Boolean);
  if (!palavras.length) return true;
  const alvo = chaveDeBusca(texto);
  return palavras.every((p) => alvo.includes(p));
}
