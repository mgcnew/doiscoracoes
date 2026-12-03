import type { ProfileId } from '@/domain/access';

/**
 * Logo depois da entrada, baixa o pacote da tela inicial do perfil (e da próxima tela mais usada),
 * para ela abrir sem esperar. Os mesmos `import()` do roteador: o navegador reaproveita o arquivo.
 */
const TELAS: Record<ProfileId, Array<() => Promise<unknown>>> = {
  proprietario: [() => import('@/features/painel/PainelPage'), () => import('@/features/pedidos/PedidosPage')],
  gerente: [() => import('@/features/painel/PainelPage'), () => import('@/features/pedidos/PedidosPage')],
  caixa: [() => import('@/features/caixa/CaixaPage'), () => import('@/features/pedidos/PedidosPage')],
  atendente: [() => import('@/features/mesas/MesasPage'), () => import('@/features/pedidos/NovoPedidoPage')],
  entregador: [() => import('@/features/entregas/EntregadorPage')],
};

const feitas = new Set<ProfileId>();

export function preCarregar(perfil: ProfileId): void {
  if (feitas.has(perfil)) return;
  feitas.add(perfil);
  // Uma de cada vez e sem atrapalhar a tela atual; falha de rede aqui não importa (a rota tenta de novo).
  const rodar = async () => {
    for (const carregar of TELAS[perfil]) await carregar().catch(() => undefined);
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(() => void rodar());
  else setTimeout(() => void rodar(), 300);
}
