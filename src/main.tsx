import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerServiceWorker } from './pwa/register';

async function start() {
  // Versão de demonstração (`vite build --mode demo`): API simulada no navegador, sem servidor nem banco.
  if (import.meta.env.MODE === 'demo') (await import('./demo/mockServer')).installMockServer();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
void start();
registerServiceWorker();
