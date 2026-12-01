import { createBrowserRouter, type RouteObject } from 'react-router';
import { AppShell } from '@/components/layout/AppShell';
import { LoginPage } from '@/features/acesso/LoginPage';
import { PainelPage } from '@/features/painel/PainelPage';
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
  { path: '*', element: <NotFound /> },
];

export const routes: RouteObject[] = [
  { path: '/entrar', element: <LoginPage /> },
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
