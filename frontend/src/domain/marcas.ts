// Somente sabores explícitos dos cadastros antigos. A escolha conserva o ID original do pedido.
export const saboresPorMarca: Record<string, string[]> = {
  Dolly: ['Guaraná', 'Laranja', 'Limão'],
  Fanta: ['Laranja', 'Uva', 'Guaraná'],
  'Coca-Cola': ['Tradicional', 'Zero'],
  Sukita: ['Laranja', 'Uva', 'Limão'],
  It: ['Laranja', 'Guaraná', 'Limão'],
  'Del Valle': ['Limonada', 'Maracujá', 'Pink', 'Uva', 'Laranja', 'Abacaxi', 'Manga'],
  Ponchito: ['Maracujá', 'Laranja', 'Citrus'],
  'H2OH!': ['Limoneto', 'Limão', 'Citrus'],
  Guaraviton: ['Açaí', 'Ginseng'],
};
const marcas = new Map(Object.entries(saboresPorMarca).flatMap(([nome, sabores]) =>
  sabores.map((sabor) => [(nome + ' ' + sabor).toLowerCase(), { nome, sabor }] as const)));

export const marcaESabor = (nome: string) => marcas.get(nome.trim().toLowerCase());
