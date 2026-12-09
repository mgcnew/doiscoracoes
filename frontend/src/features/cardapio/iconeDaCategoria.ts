import { chaveDeBusca } from '@/lib/busca';

/**
 * CAR-004: cada categoria do cardápio ganha um desenho, escolhido pelo nome (ilustrações feitas
 * na Dreamina, em public/icones-cardapio). Sem palavra conhecida, a pizza inteira.
 */
const REGRAS: Array<[RegExp, string]> = [
  [/pizza.*doce|doce.*pizza/, 'pizza-doce'],
  [/pizza.*salgad|salgad/, 'pizza-salgada'],
  [/pizza/, 'pizzas'],
  [/bebida|refri|suco|cerveja|agua|drink/, 'bebidas'],
  [/almoco|refeic|prato|marmit|executiv|janta/, 'refeicoes'],
  [/sobremesa|doce|pudim|sorvete|acai/, 'sobremesas'],
  [/lanche|burger|hamburg|sanduic/, 'lanches'],
  [/porc|petisc|frita|entrada/, 'porcoes'],
];

export function iconeDaCategoria(nome: string): string {
  const n = chaveDeBusca(nome);
  const achado = REGRAS.find(([r]) => r.test(n));
  return `/icones-cardapio/${achado?.[1] ?? 'pizzas'}.webp`;
}
