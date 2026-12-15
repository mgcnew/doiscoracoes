/**
 * Ponto único de escolha das implementações de serviço.
 * Com VITE_API_URL definido (`npm run dev:api`), o acesso, a equipe, o catálogo, os pedidos, o caixa, os pagamentos, as entregas, o financeiro, as compras, o estoque, os clientes, o cardápio do cliente, o painel e os relatórios usam a API; o resto ainda é
 * simulado em memória (dados do Claude Design) e muda para HTTP módulo a módulo.
 */
import { httpAuth } from './http/auth';
import { httpFotos } from './http/fotos';
import { httpCep } from './http/cep';
import { httpBackup } from './http/backup';
import { httpEquipe } from './http/equipe';
import { httpCaixa } from './http/caixa';
import { httpContas } from './http/contas';
import { httpEntregas } from './http/entregas';
import { httpFinanceiro } from './http/financeiro';
import { httpCardapio } from './http/cardapio';
import { httpMesaQr } from './http/mesaQr';
import { httpClientes } from './http/clientes';
import { httpConfiguracoes } from './http/configuracoes';
import { httpImpressao } from './http/impressao';
import { httpRede } from './http/rede';
import { httpWhatsapp } from './http/whatsapp';
import { httpFuncionarios } from './http/funcionarios';
import { httpPainel } from './http/painel';
import { httpRelatorios } from './http/relatorios';
import { httpCompras } from './http/compras';
import { httpEstoque } from './http/estoque';
import { httpFornecedores } from './http/fornecedores';
import { httpCatalogo, httpPedidos } from './http/pedidos';
import { httpProdutos, httpPromocoes } from './http/produtos';
import { mockAuth } from './mock/auth';
import { mockFotos } from './mock/fotos';
import { mockCep } from './mock/cep';
import { mockBackup } from './mock/backup';
import { mockPainel } from './mock/painel';
import { mockPedidos } from './mock/pedidos';
import { mockCaixa } from './mock/caixa';
import { mockContas } from './mock/contas';
import { mockEntregas } from './mock/entregas';
import { mockFinanceiro } from './mock/financeiro';
import { mockEstoque } from './mock/estoque';
import { mockProdutos } from './mock/produtos';
import { mockPromocoes } from './mock/promocoes';
import { mockClientes } from './mock/clientes';
import { mockFuncionarios } from './mock/funcionarios';
import { mockFornecedores } from './mock/fornecedores';
import { mockEquipe } from './mock/equipe';
import { mockRelatorios } from './mock/relatorios';
import { mockConfiguracoes } from './mock/configuracoes';
import { mockCatalogo } from './mock/catalogo';
import { mockCardapio } from './mock/cardapio';
import { mockMesaQr } from './mock/mesaQr';
import { mockCompras } from './mock/compras';
import { mockImpressao } from './mock/impressao';
import { mockRede } from './mock/rede';
import { mockWhatsapp } from './mock/whatsapp';

export const services = {
  auth: import.meta.env.VITE_API_URL ? httpAuth : mockAuth,
  painel: import.meta.env.VITE_API_URL ? httpPainel : mockPainel,
  pedidos: import.meta.env.VITE_API_URL ? httpPedidos : mockPedidos,
  caixa: import.meta.env.VITE_API_URL ? httpCaixa : mockCaixa,
  contas: import.meta.env.VITE_API_URL ? httpContas : mockContas,
  entregas: import.meta.env.VITE_API_URL ? httpEntregas : mockEntregas,
  financeiro: import.meta.env.VITE_API_URL ? httpFinanceiro : mockFinanceiro,
  estoque: import.meta.env.VITE_API_URL ? httpEstoque : mockEstoque,
  produtos: import.meta.env.VITE_API_URL ? httpProdutos : mockProdutos,
  promocoes: import.meta.env.VITE_API_URL ? httpPromocoes : mockPromocoes,
  clientes: import.meta.env.VITE_API_URL ? httpClientes : mockClientes,
  funcionarios: import.meta.env.VITE_API_URL ? httpFuncionarios : mockFuncionarios,
  fornecedores: import.meta.env.VITE_API_URL ? httpFornecedores : mockFornecedores,
  equipe: import.meta.env.VITE_API_URL ? httpEquipe : mockEquipe,
  relatorios: import.meta.env.VITE_API_URL ? httpRelatorios : mockRelatorios,
  configuracoes: import.meta.env.VITE_API_URL ? httpConfiguracoes : mockConfiguracoes,
  catalogo: import.meta.env.VITE_API_URL ? httpCatalogo : mockCatalogo,
  cardapio: import.meta.env.VITE_API_URL ? httpCardapio : mockCardapio,
  mesaQr: import.meta.env.VITE_API_URL ? httpMesaQr : mockMesaQr,
  compras: import.meta.env.VITE_API_URL ? httpCompras : mockCompras,
  impressao: import.meta.env.VITE_API_URL ? httpImpressao : mockImpressao,
  rede: import.meta.env.VITE_API_URL ? httpRede : mockRede,
  whatsapp: import.meta.env.VITE_API_URL ? httpWhatsapp : mockWhatsapp,
  fotos: import.meta.env.VITE_API_URL ? httpFotos : mockFotos,
  cep: import.meta.env.VITE_API_URL ? httpCep : mockCep,
  backup: import.meta.env.VITE_API_URL ? httpBackup : mockBackup,
};

export type Services = typeof services;
