import { api } from '@/services/http/client';

/**
 * AVI-001 (g): notificações do celular. O aparelho aceita, o navegador gera a inscrição com a
 * chave pública do servidor, e o servidor passa a mandar os avisos para a pessoa que está no
 * sistema. Só com o servidor (no modo demonstração não há o que enviar).
 */
const comServidor = Boolean(import.meta.env.VITE_API_URL);

export type SituacaoNotificacoes =
  | 'sem_servidor'
  | 'sem_suporte'
  /** iPhone e iPad: só funciona com o sistema adicionado à Tela de Início. */
  | 'instalar_no_iphone'
  | 'desligado_no_servidor'
  | 'bloqueado'
  | 'ativo'
  | 'inativo';

export const ehIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const instalado = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const suporta = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** Registra o service worker (só com o servidor, no build de produção). */
export function registrarServiceWorker(): void {
  if (!comServidor || !import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => undefined));
}

async function inscricaoAtual(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export async function situacao(): Promise<SituacaoNotificacoes> {
  if (!comServidor) return 'sem_servidor';
  if (!suporta()) return ehIos() && !instalado() ? 'instalar_no_iphone' : 'sem_suporte';
  if (ehIos() && !instalado()) return 'instalar_no_iphone';
  const { chave } = await api<{ chave: string | null }>('GET', '/push/chave');
  if (!chave) return 'desligado_no_servidor';
  if (Notification.permission === 'denied') return 'bloqueado';
  return Notification.permission === 'granted' && (await inscricaoAtual()) ? 'ativo' : 'inativo';
}

const paraUint8 = (base64: string) => {
  const b = atob((base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

/** Pede a permissão (precisa ser num toque da pessoa) e inscreve este aparelho. */
export async function ativar(): Promise<SituacaoNotificacoes> {
  const permissao = await Notification.requestPermission();
  if (permissao !== 'granted') return permissao === 'denied' ? 'bloqueado' : 'inativo';
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('/sw.js'));
  await navigator.serviceWorker.ready;
  const { chave } = await api<{ chave: string | null }>('GET', '/push/chave');
  if (!chave) return 'desligado_no_servidor';
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: paraUint8(chave) }));
  const json = sub.toJSON();
  await api('POST', '/push/inscricoes', { endpoint: json.endpoint, keys: json.keys, aparelho: navigator.userAgent.slice(0, 200) });
  return 'ativo';
}

export async function desativar(): Promise<void> {
  const sub = await inscricaoAtual();
  if (!sub) return;
  await api('POST', '/push/inscricoes/remover', { endpoint: sub.endpoint }).catch(() => undefined);
  await sub.unsubscribe();
}

/**
 * Aparelho compartilhado (o computador do caixa): ao sair, deixa de receber os avisos de quem saiu;
 * a permissão do navegador continua, e quem entrar em seguida passa a receber os dele.
 */
export async function soltarAoSair(): Promise<void> {
  if (!comServidor || !suporta()) return;
  const sub = await inscricaoAtual().catch(() => null);
  if (sub) await api('POST', '/push/inscricoes/remover', { endpoint: sub.endpoint }).catch(() => undefined);
}

/** Ao entrar: se este aparelho já aceitou as notificações, passa a receber as desta pessoa. */
export async function reinscreverAoEntrar(): Promise<void> {
  if (!comServidor || !suporta() || Notification.permission !== 'granted') return;
  const sub = await inscricaoAtual().catch(() => null);
  if (!sub) return;
  const json = sub.toJSON();
  await api('POST', '/push/inscricoes', { endpoint: json.endpoint, keys: json.keys, aparelho: navigator.userAgent.slice(0, 200) }).catch(() => undefined);
}

export async function enviarTeste(): Promise<number> {
  return (await api<{ enviados: number }>('POST', '/push/teste')).enviados;
}
