import type { EntregaResumo, Entregador, Periodo } from '@/domain/entregas';

/** Dados do design (artboard "Entregas"), em centavos. Taxa de entrega de exemplo: R$ 8,00. */
const entrega = (numero: number, etapa: EntregaResumo['etapa'], cliente: string, endereco: string, produtos: number, pago: boolean, hora: string): EntregaResumo => ({
  id: String(numero),
  numero,
  etapa,
  cliente,
  telefone: '(35) 99812-4470',
  endereco,
  total: produtos + 800,
  falta: pago ? 0 : produtos + 800,
  taxaEntrega: 800,
  remuneracao: 800,
  hora,
  // PED-004: o combinado com o cliente, que o entregador vê no cartão.
  ...(!pago && { pagamentoCombinado: numero === 1047 ? 'Dinheiro na entrega, troco para 150,00' : 'Dinheiro na entrega' }),
});

const periodo = (id: string, desde: string, entregas: EntregaResumo[], antes: number): Periodo => ({
  id,
  desde,
  pendenciasAnteriores: 0,
  cienciaPor: null,
  entregas,
  quantidadeEntregas: antes,
  // "antes": entregas já feitas e acertadas mais cedo, no mesmo período.
  remuneracao: { entregas: antes * 800, ajustes: [], devida: antes * 800, paga: 0, aPagar: antes * 800 },
  pendente: 0,
  encerradoEm: null,
  justificativa: null,
  repasses: [],
  fundo: [],
});

export const PRONTOS: EntregaResumo[] = [entrega(1045, 'pronto', 'Patrícia Andrade', 'Rua das Palmeiras, 58, Jardim América', 13200, false, '')];

export const ENTREGADORES: Entregador[] = [
  {
    id: 'marcos',
    nome: 'Marcos',
    periodo: periodo(
      'p-marcos',
      'Ter 02/12, 18h00',
      [
        entrega(1047, 'entrega', 'Ana Paula S.', 'Rua das Acácias, 214', 11800, false, 'saiu 20h22'),
        entrega(1044, 'entrega', 'Bruno Carvalho', 'Av. Brasil, 932, ap. 12', 8000, false, 'saiu 20h22'),
      ],
      5,
    ),
    naRua: [],
    pendencias: [],
    pendenteAnterior: 0,
    pendenteTotal: 0,
    fundo: 0,
  },
  {
    id: 'diego',
    nome: 'Diego',
    periodo: periodo('p-diego', 'Ter 02/12, 18h00', [entrega(1043, 'entrega', 'Helena Rocha', 'Rua Sete de Setembro, 41', 6400, true, 'saiu 20h15')], 5),
    naRua: [],
    pendencias: [],
    pendenteAnterior: 0,
    pendenteTotal: 0,
    fundo: 0,
  },
  { id: 'sergio', nome: 'Sérgio', periodo: null, naRua: [], pendencias: [], pendenteAnterior: 0, pendenteTotal: 0, fundo: 0 },
];

const fechado = (id: string, dia: string, n: number, meio: string): Periodo => ({
  ...periodo(id, dia, [], n),
  remuneracao: { entregas: n * 800, ajustes: [], devida: n * 800, paga: n * 800, aPagar: 0 },
  encerradoEm: dia,
  justificativa: meio,
});

export const ANTERIORES: Record<string, Periodo[]> = {
  marcos: [fechado('a1', 'Sex 27/11', 6, 'pago no Pix'), fechado('a2', 'Qui 26/11', 4, 'pago em dinheiro'), fechado('a3', 'Qua 25/11', 5, 'pago em dinheiro')],
};

/** Para a lista de entregadores do Quadro. */
export const RIDERS = ENTREGADORES.filter((e) => e.id !== 'sergio').map((e) => ({ id: e.id, nome: e.nome }));
