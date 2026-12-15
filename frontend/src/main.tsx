import 'core-js/actual/object/has-own';
import 'core-js/actual/array/at';
import 'core-js/actual/string/at';
import 'core-js/actual/string/replace-all';
import 'core-js/actual/structured-clone';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { prepararLayoutAntigo } from './lib/layoutAntigo';
import { App } from './App';
import { registrarServiceWorker } from './lib/notificacoes';
// INT-005: o modo PDV deste aparelho vale desde a primeira tela.
import { appAndroid } from './lib/aparelho';
import { router } from './app/router';

// No caixa, dois dedos devem manter a escala mesmo em modais e painéis roláveis.
if (!appAndroid) {
  const ajustarToque = () => {
    const rota = router.state.matches[0]?.route.path;
    document.documentElement.style.touchAction =
      rota === '/cardapio' || rota === '/mesa/:codigo' ? '' : 'pan-x pan-y';
  };
  ajustarToque();
  router.subscribe(ajustarToque);
}

// AVI-001 (g): o service worker das notificações do celular (com o servidor, em produção).
registrarServiceWorker();
prepararLayoutAntigo();

const root = document.getElementById('root');
if (!root) throw new Error('Elemento #root não encontrado');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
