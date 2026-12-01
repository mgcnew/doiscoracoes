export interface SupplierPurchase {
  data: string;
  titulo: string;
  sub: string;
  forma: string;
  valor: number;
}

export interface Supplier {
  id: string;
  nome: string;
  tipo: string;
  aberto: string;
  /** O design usa "[CNPJ DO FORNECEDOR]" como marcador: o dado real não foi informado. */
  dados: string;
  cards: Array<[string, string]>;
  hist: SupplierPurchase[];
}

const H = (data: string, titulo: string, sub: string, forma: string, valor: number): SupplierPurchase => ({ data, titulo, sub, forma, valor });

export const SUPPLIERS: Supplier[] = [
  { id: 'serra', nome: 'Distribuidora Serra Bebidas', tipo: 'Bebidas, entrega às terças e sextas', aberto: '3 contas', dados: 'CNPJ [CNPJ DO FORNECEDOR]. Vendedor Márcio, (35) 99654-2210. Prazo de 15 e 30 dias no boleto.', cards: [['Comprado em novembro', 'R$ 6.918,40'], ['Em aberto', 'R$ 4.052,80'], ['Última compra', '28/11']],
    hist: [H('28/11', 'NF-e 4907, 7 itens', 'Conferida por Vanessa, faltaram 6 cervejas', 'Boleto 2x', 2212.8), H('20/11', 'NF-e 4821, 5 itens', 'Conferida por Vanessa', 'Boleto', 1840.0), H('13/11', 'NF-e 4766, 6 itens', 'Conferida por Valdeci', 'Boleto', 2865.6)] },
  { id: 'lat', nome: 'Laticínios Bom Pasto', tipo: 'Mussarela e catupiry', aberto: '2 contas', dados: 'CNPJ [CNPJ DO FORNECEDOR]. Pedido por telefone, (35) 3221-5560. Parcela em 3 vezes.', cards: [['Comprado em novembro', 'R$ 6.480,00'], ['Em aberto', 'R$ 4.320,00'], ['Última compra', '02/11']],
    hist: [H('02/11', 'NF-e 11820, mussarela 60 kg, catupiry 20 kg', 'Conferida por Vanessa', 'Boleto 3x', 6480.0)] },
  { id: 'horti', nome: 'Hortifrúti Central', tipo: 'Verduras e legumes, compra no dia', aberto: '', dados: 'Sem CNPJ cadastrado. Compras pagas na hora, sem nota eletrônica.', cards: [['Comprado em novembro', 'R$ 1.642,30'], ['Em aberto', 'R$ 0,00'], ['Última compra', '27/11']],
    hist: [H('27/11', 'Tomate, cebola e alface', 'Registrado por Juliana no caixa', 'Dinheiro do caixa', 134.0), H('24/11', 'Compra semanal', 'Registrado por Valdeci', 'Pix', 412.6)] },
  { id: 'gas', nome: 'Gás Fácil Distribuidora', tipo: 'Gás GLP', aberto: '1 vencida', dados: 'CNPJ [CNPJ DO FORNECEDOR]. Entrega em até 2 horas, (35) 3221-9090.', cards: [['Comprado em novembro', 'R$ 640,00'], ['Em aberto', 'R$ 640,00'], ['Última compra', '11/11']],
    hist: [H('11/11', '2 botijões P45', 'Registrado por Valdeci', 'Boleto', 640.0)] },
  { id: 'atac', nome: 'Atacarejo Bom Preço', tipo: 'Compra semanal no atacarejo', aberto: '', dados: 'Compras maiores feitas por Valdeci, pagas no cartão da conta principal.', cards: [['Comprado em novembro', 'R$ 9.104,55'], ['Em aberto', 'R$ 0,00'], ['Última compra', '25/11']],
    hist: [H('25/11', 'Farinha, óleo, embalagens, limpeza', 'Registrado por Valdeci', 'Cartão', 2318.9)] },
];
