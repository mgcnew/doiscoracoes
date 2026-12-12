/**
 * INT-005 (c): o PDV da loja mostra só o operacional — pedidos, mesas e o despacho das entregas.
 * Receber, caixa, acertos e a gestão ficam no computador do caixa. É organização da tela, não
 * segurança: as permissões da pessoa continuam valendo no servidor.
 */
export function caminhoNoPdv(caminho: string): boolean {
  if (/^\/pedidos\/[^/]+\/pagamento\/?$/.test(caminho)) return false;
  return /^\/(pedidos|mesas|entregas|entregador)(\/|$)/.test(caminho);
}

/** A tela inicial no PDV: a da pessoa, se for operacional; senão, o quadro de pedidos. */
export function inicioNoPdv(inicio: string): string {
  return caminhoNoPdv(inicio) ? inicio : '/pedidos';
}
