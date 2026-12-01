export interface Customer {
  id: string;
  nome: string;
  tel: string;
  desde: string;
  resumo: string;
  pedidos: string;
  /** Restrição completa: só proprietários e gerentes. */
  restr?: string;
  /** Orientação curta para quem atende. */
  restrShort?: string;
  contatos: Array<{ icon: 'tel' | 'local'; v: string; label: string }>;
  prefs: string[];
  hist: Array<{ data: string; n: string; itens: string; tipo: string; v: string }>;
}

const K = (icon: 'tel' | 'local', v: string, label: string) => ({ icon, v, label });
const H = (data: string, n: string, itens: string, tipo: string, v: string) => ({ data, n, itens, tipo, v });

export const CUSTOMERS: Customer[] = [
  { id: 'luciana', nome: 'Luciana Moraes', tel: '(35) 99812-4470', desde: 'março de 2023', resumo: '34 pedidos, a maioria delivery à noite.', pedidos: '34 pedidos',
    contatos: [K('tel', '(35) 99812-4470', 'Celular, WhatsApp'), K('local', 'Rua Tiradentes, 1.120, Centro', 'Casa, taxa R$ 8,00'), K('local', 'Av. Brasil, 2.050, sala 4, Jardim América', 'Trabalho, taxa R$ 10,00')],
    prefs: ['Pizza sem cebola', 'Paga em dinheiro', 'Prefere Coca-Cola'],
    hist: [H('28/11, 20h38', '#1051', 'Pizza G portuguesa, Coca-Cola 2 L', 'Delivery', 'R$ 94,90'), H('21/11, 20h12', '#0987', 'Pizza G calabresa, Guaraná 2 L', 'Delivery', 'R$ 84,90'), H('14/11, 12h20', '#0912', 'Marmitex grande', 'Retirada', 'R$ 24,90'), H('07/11, 19h55', '#0856', '2 pizzas G, Coca-Cola 2 L', 'Delivery', 'R$ 152,80')] },
  { id: 'patricia', nome: 'Patrícia Andrade', tel: '(35) 99140-2281', desde: 'janeiro de 2022', resumo: '61 pedidos.', pedidos: '61 pedidos',
    contatos: [K('tel', '(35) 99140-2281', 'Celular'), K('local', 'Rua das Palmeiras, 58, Jardim América', 'Casa, taxa R$ 8,00')], prefs: ['Família com 4 pessoas', 'Paga no cartão'], hist: [H('28/11, 20h05', '#1045', '2 pizzas G, Guaraná 2 L', 'Delivery', 'R$ 140,00')] },
  { id: 'carlos', nome: 'Carlos Eduardo R.', tel: '(35) 98877-0153', desde: 'junho de 2024', resumo: '9 pedidos.', pedidos: '9 pedidos', restr: 'Pedido de 12/09 entregue e não pago em dinheiro. Combinado com Valdeci: aceitar só pagamento antecipado.', restrShort: 'Aceitar só Pix ou cartão antecipado',
    contatos: [K('tel', '(35) 98877-0153', 'Celular'), K('local', 'Rua Coronel Pedro, 310', 'Casa, taxa R$ 12,00')], prefs: ['Pizza bem passada'], hist: [H('20/11, 21h10', '#0975', 'Pizza G quatro queijos', 'Delivery', 'R$ 82,90')] },
  { id: 'bruno', nome: 'Bruno Carvalho', tel: '(35) 99733-6618', desde: 'outubro de 2025', resumo: '5 pedidos.', pedidos: '5 pedidos',
    contatos: [K('tel', '(35) 99733-6618', 'Celular'), K('local', 'Av. Brasil, 932, ap. 12', 'Casa, taxa R$ 8,00')], prefs: ['Leva troco para R$ 100'], hist: [H('28/11, 20h10', '#1044', 'Pizza G calabresa, Coca-Cola 2 L', 'Delivery', 'R$ 88,00')] },
  { id: 'sonia', nome: 'Sônia Ribeiro', tel: '(35) 3221-7719', desde: 'agosto de 2016', resumo: '128 pedidos, almoço quase todo dia.', pedidos: '128 pedidos',
    contatos: [K('tel', '(35) 3221-7719', 'Fixo')], prefs: ['Marmitex sem farofa', 'Retira no balcão'], hist: [H('28/11, 20h39', '#1052', 'Pizza M mussarela', 'Balcão', 'R$ 44,90')] },
];
