import { Navigate, createBrowserRouter, type RouteObject } from 'react-router';
import { AppShell } from '@/components/layout/AppShell';
import { LoginPage } from '@/features/acesso/LoginPage';
import type { ModuleId } from '@/domain/access';
import type { ReactNode } from 'react';
import { HomeRedirect, RequireModule, RequireUser } from './guards';
import { NotFound } from './NotFound';
import { page } from './lazyPage';

// Cada tela vira um pacote separado: o celular só baixa o que abrir.
const PainelPage = page(() => import('@/features/painel/PainelPage'), 'PainelPage');
const PedidosPage = page(() => import('@/features/pedidos/PedidosPage'), 'PedidosPage');
const NovoPedidoPage = page(() => import('@/features/pedidos/NovoPedidoPage'), 'NovoPedidoPage');
const HistoricoPage = page(() => import('@/features/pedidos/HistoricoPage'), 'HistoricoPage');
const ReceberPagamentoPage = page(() => import('@/features/pedidos/ReceberPagamentoPage'), 'ReceberPagamentoPage');
const CozinhaPage = page(() => import('@/features/cozinha/CozinhaPage'), 'CozinhaPage');
const CaixaPage = page(() => import('@/features/caixa/CaixaPage'), 'CaixaPage');
const EntregasPage = page(() => import('@/features/entregas/EntregasPage'), 'EntregasPage');
const FinanceiroPage = page(() => import('@/features/financeiro/FinanceiroPage'), 'FinanceiroPage');
const ContasPage = page(() => import('@/features/financeiro/ContasPage'), 'ContasPage');
const FornecedoresPage = page(() => import('@/features/compras/FornecedoresPage'), 'FornecedoresPage');
const CompraXmlPage = page(() => import('@/features/compras/CompraXmlPage'), 'CompraXmlPage');
const ContagemPage = page(() => import('@/features/estoque/EstoquePage'), 'ContagemPage');
const EstoquePage = page(() => import('@/features/estoque/EstoquePage'), 'EstoquePage');
const EscalaPage = page(() => import('@/features/funcionarios/EscalaPage'), 'EscalaPage');
const FuncionariosPage = page(() => import('@/features/funcionarios/FuncionariosPage'), 'FuncionariosPage');
const ImpressaoPage = page(() => import('@/features/impressao/ImpressaoPage'), 'ImpressaoPage');
const CardapioClientePage = page(() => import('@/features/cardapio/CardapioClientePage'), 'CardapioClientePage');
const MesaClientePage = page(() => import('@/features/mesaQr/MesaClientePage'), 'MesaClientePage');
const ProdutosPage = page(() => import('@/features/produtos/ProdutosPage'), 'ProdutosPage');
const PromocoesPage = page(() => import('@/features/produtos/PromocoesPage'), 'PromocoesPage');
const ClientesPage = page(() => import('@/features/clientes/ClientesPage'), 'ClientesPage');
const RelatoriosPage = page(() => import('@/features/relatorios/RelatoriosPage'), 'RelatoriosPage');
const ConfiguracoesPage = page(() => import('@/features/configuracoes/ConfiguracoesPage'), 'ConfiguracoesPage');
const DesignSystemPage = page(() => import('@/features/designsystem/DesignSystemPage'), 'DesignSystemPage');
const EntregadorAcertoPage = page(() => import('@/features/entregas/EntregadorPage'), 'EntregadorAcertoPage');
const EntregadorPage = page(() => import('@/features/entregas/EntregadorPage'), 'EntregadorPage');
const MesaPage = page(() => import('@/features/mesas/MesasPage'), 'MesaPage');
const MesasPage = page(() => import('@/features/mesas/MesasPage'), 'MesasPage');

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
  { path: 'impressao', element: m('caixa', <ImpressaoPage />) },
  { path: 'estoque/:id', element: m('estoque', <ContagemPage />) },
  { path: 'escala', element: <EscalaPage /> },
  { path: 'funcionarios', element: m('funcionarios', <FuncionariosPage />) },
  { path: 'produtos', element: m('produtos', <ProdutosPage />) },
  { path: 'promocoes', element: m('promocoes', <PromocoesPage />) },
  { path: 'clientes', element: m('clientes', <ClientesPage />) },
  // Usuários e permissões agora é uma seção das Configurações; o endereço antigo leva até ela.
  { path: 'permissoes', element: <Navigate to="/configuracoes?secao=usuarios" replace /> },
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
  { path: '/mesa/:codigo', element: <MesaClientePage /> },
  {
    path: '/cozinha',
    element: (
      <RequireUser>
        <RequireModule module="pedidos" need="coz_preparo">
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
