/**
 * Leitura do XML da NF-e (modelo 55) no navegador: só os campos que a compra usa. Sem biblioteca:
 * o XML da nota é regular, e cada campo é lido pela tag. Valores em centavos; quantidades em
 * milésimos da unidade da nota.
 */

export interface ItemNfe {
  descricao: string;
  /** Unidade comercial da nota ("UN", "FD", "CX", "KG"). */
  unidade: string;
  quantidade: number;
  /** Total do item na nota, em centavos. */
  total: number;
  ean: string | null;
}

export interface Nfe {
  chave: string | null;
  numero: string;
  /** AAAA-MM-DD. */
  emitidaEm: string;
  fornecedor: { nome: string; documento: string | null };
  itens: ItemNfe[];
  /** Duplicatas (boletos): valor em centavos e vencimento AAAA-MM-DD. */
  parcelas: Array<{ valor: number; vencimento: string }>;
  total: number;
}

const tag = (xml: string, nome: string): string | null => {
  const m = new RegExp(`<(?:\\w+:)?${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${nome}>`).exec(xml);
  return m?.[1] !== undefined ? decodificar(m[1].trim()) : null;
};
const todas = (xml: string, nome: string): string[] => [...xml.matchAll(new RegExp(`<(?:\\w+:)?${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${nome}>`, 'g'))].map((m) => m[1] ?? '');
const decodificar = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const centavos = (s: string | null) => Math.round(Number(s ?? '0') * 100);
const milesimos = (s: string | null) => Math.round(Number(s ?? '0') * 1000);

export class NfeInvalida extends Error {}

export function lerNfe(xml: string): Nfe {
  const inf = tag(xml, 'infNFe');
  if (!inf) throw new NfeInvalida('O arquivo não parece ser o XML de uma NF-e.');
  const id = /<(?:\w+:)?infNFe[^>]*\sId="NFe(\d{44})"/.exec(xml)?.[1] ?? null;
  const ide = tag(inf, 'ide') ?? '';
  const emit = tag(inf, 'emit') ?? '';
  const emissao = tag(ide, 'dhEmi') ?? tag(ide, 'dEmi') ?? '';
  const itens = todas(inf, 'det').map((det) => {
    const prod = tag(det, 'prod') ?? '';
    const ean = tag(prod, 'cEAN');
    return {
      descricao: tag(prod, 'xProd') ?? 'Item sem descrição',
      unidade: (tag(prod, 'uCom') ?? 'UN').toUpperCase(),
      quantidade: milesimos(tag(prod, 'qCom')),
      total: centavos(tag(prod, 'vProd')) - centavos(tag(prod, 'vDesc')),
      ean: ean && /^\d{8,14}$/.test(ean) ? ean : null,
    };
  });
  if (!itens.length) throw new NfeInvalida('A nota não tem itens.');
  const total = centavos(tag(tag(inf, 'ICMSTot') ?? '', 'vNF')) || itens.reduce((t, i) => t + i.total, 0);
  const parcelas = todas(tag(inf, 'cobr') ?? '', 'dup')
    .map((d) => ({ valor: centavos(tag(d, 'vDup')), vencimento: tag(d, 'dVenc') ?? '' }))
    .filter((p) => p.valor > 0 && /^\d{4}-\d{2}-\d{2}$/.test(p.vencimento));
  return {
    chave: id,
    numero: tag(ide, 'nNF') ?? '',
    emitidaEm: emissao.slice(0, 10),
    fornecedor: { nome: tag(emit, 'xFant') ?? tag(emit, 'xNome') ?? 'Fornecedor', documento: tag(emit, 'CNPJ') ?? tag(emit, 'CPF') },
    itens,
    parcelas,
    total,
  };
}

/**
 * A soma dos itens pode diferir do total da nota (frete, impostos, desconto geral). A compra
 * precisa bater com as parcelas, então a diferença vai para o último item.
 */
export function itensQueSomam(nfe: Nfe): ItemNfe[] {
  const soma = nfe.itens.reduce((t, i) => t + i.total, 0);
  const alvo = nfe.parcelas.length ? nfe.parcelas.reduce((t, p) => t + p.valor, 0) : nfe.total;
  const dif = alvo - soma;
  if (!dif) return nfe.itens;
  return nfe.itens.map((i, k) => (k === nfe.itens.length - 1 ? { ...i, total: Math.max(0, i.total + dif) } : i));
}
