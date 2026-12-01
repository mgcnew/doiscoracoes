import type { Delivery, Rider } from '@/domain/entregas';

export const MARCOS: Rider = { id: 'marcos', nome: 'Marcos', ini: 'MA', antes: 5 };

export const RIDERS: Rider[] = [
  MARCOS,
  { id: 'diego', nome: 'Diego', ini: 'DI', antes: 5 },
  { id: 'sergio', nome: 'Sérgio', ini: 'SE', antes: 0, folga: true },
];

export const DELIVERIES: Delivery[] = [
  { id: 1045, status: 'pronto', rider: '', cliente: 'Patrícia Andrade', endereco: 'Rua das Palmeiras, 58, Jardim América', produtos: 132, forma: 'cartao', hora: '' },
  { id: 1047, status: 'rua', rider: 'marcos', cliente: 'Ana Paula S.', endereco: 'Rua das Acácias, 214', produtos: 118, forma: 'dinheiro', troco: 150, hora: 'saiu 20h22' },
  { id: 1044, status: 'rua', rider: 'marcos', cliente: 'Bruno Carvalho', endereco: 'Av. Brasil, 932, ap. 12', produtos: 80, forma: 'dinheiro', troco: 100, hora: 'saiu 20h22' },
  { id: 1043, status: 'rua', rider: 'diego', cliente: 'Helena Rocha', endereco: 'Rua Sete de Setembro, 41', produtos: 64, forma: 'pix', hora: 'saiu 20h15' },
];

export const ACERTOS_ANTERIORES: Record<string, Array<{ dia: string; info: string; valor: number }>> = {
  marcos: [
    { dia: 'Sex 27/11', info: '6 entregas, pago no Pix', valor: 48 },
    { dia: 'Qui 26/11', info: '4 entregas, pago em dinheiro', valor: 32 },
    { dia: 'Qua 25/11', info: '5 entregas, pago em dinheiro', valor: 40 },
  ],
};
