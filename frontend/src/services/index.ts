/**
 * Ponto único de escolha das implementações de serviço.
 * Hoje: tudo simulado em memória (dados do Claude Design).
 * Integração futura: implementar os mesmos contratos com HTTP e trocar aqui.
 */
import { mockAuth } from './mock/auth';
import { mockPainel } from './mock/painel';
import { mockPedidos } from './mock/pedidos';
import { mockCaixa } from './mock/caixa';
import { mockEntregas } from './mock/entregas';

export const services = {
  auth: mockAuth,
  painel: mockPainel,
  pedidos: mockPedidos,
  caixa: mockCaixa,
  entregas: mockEntregas,
};

export type Services = typeof services;
