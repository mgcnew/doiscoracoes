import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { registrarServiceWorker } from './lib/notificacoes';

// AVI-001 (g): o service worker das notificações do celular (com o servidor, em produção).
registrarServiceWorker();

const root = document.getElementById('root');
if (!root) throw new Error('Elemento #root não encontrado');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
