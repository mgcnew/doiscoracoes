import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { registrarServiceWorker } from './lib/notificacoes';
// INT-005: o modo PDV deste aparelho vale desde a primeira tela.
import './lib/aparelho';

// AVI-001 (g): o service worker das notificações do celular (com o servidor, em produção).
registrarServiceWorker();

const root = document.getElementById('root');
if (!root) throw new Error('Elemento #root não encontrado');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
