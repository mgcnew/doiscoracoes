/**
 * Ponto único de escolha das implementações de serviço.
 * Hoje: tudo simulado em memória (dados do Claude Design).
 * Integração futura: implementar os mesmos contratos com HTTP e trocar aqui.
 */
import { mockAuth } from './mock/auth';
import { mockPainel } from './mock/painel';

export const services = {
  auth: mockAuth,
  painel: mockPainel,
};

export type Services = typeof services;
