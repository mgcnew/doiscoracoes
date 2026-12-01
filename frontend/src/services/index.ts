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
import { mockFinanceiro } from './mock/financeiro';
import { mockEstoque } from './mock/estoque';
import { mockProdutos } from './mock/produtos';
import { mockPromocoes } from './mock/promocoes';
import { mockClientes } from './mock/clientes';
import { mockFuncionarios } from './mock/funcionarios';
import { mockFornecedores } from './mock/fornecedores';
import { mockPermissoes } from './mock/permissoes';
import { mockRelatorios } from './mock/relatorios';
import { mockConfiguracoes } from './mock/configuracoes';
import { mockCatalogo } from './mock/catalogo';
import { mockCardapio } from './mock/cardapio';
import { mockCompras } from './mock/compras';

export const services = {
  auth: mockAuth,
  painel: mockPainel,
  pedidos: mockPedidos,
  caixa: mockCaixa,
  entregas: mockEntregas,
  financeiro: mockFinanceiro,
  estoque: mockEstoque,
  produtos: mockProdutos,
  promocoes: mockPromocoes,
  clientes: mockClientes,
  funcionarios: mockFuncionarios,
  fornecedores: mockFornecedores,
  permissoes: mockPermissoes,
  relatorios: mockRelatorios,
  configuracoes: mockConfiguracoes,
  catalogo: mockCatalogo,
  cardapio: mockCardapio,
  compras: mockCompras,
};

export type Services = typeof services;
