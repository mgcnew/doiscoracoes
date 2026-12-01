import { createBrowserRouter, type RouteObject } from 'react-router';
import { AppShell } from '@/components/layout/AppShell';
import { LoginPage } from '@/features/acesso/LoginPage';
import { PainelPage } from '@/features/painel/PainelPage';
import { PedidosPage } from '@/features/pedidos/PedidosPage';
import { NovoPedidoPage } from '@/features/pedidos/NovoPedidoPage';
import { HistoricoPage } from '@/features/pedidos/HistoricoPage';
import { ReceberPagamentoPage } from '@/features/pedidos/ReceberPagamentoPage';
import { CozinhaPage } from '@/features/cozinha/CozinhaPage';
import { CaixaPage } from '@/features/caixa/CaixaPage';
import { EntregasPage } from '@/features/entregas/EntregasPage';
import { FinanceiroPage } from '@/features/financeiro/FinanceiroPage';
import { ContasPage } from '@/features/financeiro/ContasPage';
import { FornecedoresPage } from '@/features/compras/FornecedoresPage';
import { CompraXmlPage } from '@/features/compras/CompraXmlPage';
import { ContagemPage, EstoquePage } from '@/features/estoque/EstoquePage';
import { FuncionariosPage } from '@/features/funcionarios/FuncionariosPage';
import { CardapioClientePage } from '@/features/cardapio/CardapioClientePage';
import { ProdutosPage } from '@/features/produtos/ProdutosPage';
import { PromocoesPage } from '@/features/produtos/PromocoesPage';
import { ClientesPage } from '@/features/clientes/ClientesPage';
import { PermissoesPage } from '@/features/permissoes/PermissoesPage';
import { RelatoriosPage } from '@/features/relatorios/RelatoriosPage';
import { ConfiguracoesPage } from '@/features/configuracoes/ConfiguracoesPage';
import { DesignSystemPage } from '@/features/designsystem/DesignSystemPage';
import { EntregadorAcertoPage, EntregadorPage } from '@/features/entregas/EntregadorPage';
import { MesaPage, MesasPage } from '@/features/mesas/MesasPage';
import type { ModuleId } from '@/domain/access';
import type { ReactNode } from 'react';
import { HomeRedirect, RequireModule, RequireUser } from './guards';
import { NotFound } from './NotFound';

const internal: RouteObject[] = [
  { index: true, element: <HomeRedirect /> },
  {
    path: 'inicio',
    element: (
      <RequireModule module="painel" only={['proprietario', 'gerente']}>
        <PainelPage />
      </RequireModule>
    ),
  },
  { path: 'pedidos', element: m('pedidos', <PedidosPage />) },
  { path: 'pedidos/novo', element: m('pedidos', <NovoPedidoPage />) },
  { path: 'pedidos/historico', element: m('pedidos', <HistoricoPage />) },
  { path: 'pedidos/:id/pagamento', element: m('pedidos', <ReceberPagamentoPage />) },
  { path: 'mesas', element: m('pedidos', <MesasPage />) },
  { path: 'mesas/:n', element: m('pedidos', <MesaPage />) },
  { path: 'caixa', element: m('caixa', <CaixaPage />) },
  {
    path: 'entregas',
    element: (
      <RequireModule module="entregas" only={['proprietario', 'gerente', 'caixa']}>
        <EntregasPage />
      </RequireModule>
    ),
  },
  { path: 'entregador', element: <RequireModule module="entregas" only={['entregador']}><EntregadorPage /></RequireModule> },
  { path: 'entregador/acerto', element: <RequireModule module="entregas" only={['entregador']}><EntregadorAcertoPage /></RequireModule> },
  { path: 'financeiro', element: m('financeiro', <FinanceiroPage />) },
  { path: 'financeiro/contas', element: m('financeiro', <ContasPage />) },
  { path: 'compras', element: m('compras', <FornecedoresPage />) },
  { path: 'compras/nota-fiscal', element: m('compras', <CompraXmlPage />) },
  { path: 'estoque', element: m('estoque', <EstoquePage />) },
  { path: 'estoque/:id', element: m('estoque', <ContagemPage />) },
  { path: 'funcionarios', element: m('funcionarios', <FuncionariosPage />) },
  { path: 'produtos', element: m('produtos', <ProdutosPage />) },
  { path: 'promocoes', element: m('promocoes', <PromocoesPage />) },
  { path: 'clientes', element: m('clientes', <ClientesPage />) },
  { path: 'permissoes', element: m('permissoes', <PermissoesPage />) },
  { path: 'relatorios', element: m('relatorios', <RelatoriosPage />) },
  { path: 'configuracoes', element: m('configuracoes', <ConfiguracoesPage />) },
  { path: 'design-system', element: m('configuracoes', <DesignSystemPage />) },
  { path: '*', element: <NotFound /> },
];

function m(module: ModuleId, el: ReactNode) {
  return <RequireModule module={module}>{el}</RequireModule>;
}

export const routes: RouteObject[] = [
  { path: '/entrar', element: <LoginPage /> },
  { path: '/cardapio', element: <CardapioClientePage /> },
  {
    path: '/cozinha',
    element: (
      <RequireUser>
        <RequireModule module="pedidos">
          <CozinhaPage />
        </RequireModule>
      </RequireUser>
    ),
  },
  {
    path: '/',
    element: (
      <RequireUser>
        <AppShell />
      </RequireUser>
    ),
    children: internal,
  },
];

export const router = createBrowserRouter(routes);
