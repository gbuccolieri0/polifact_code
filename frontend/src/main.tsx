import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './hooks/usePwaInstall';
import App from './App.tsx';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // ignore if blocked by browser privacy mode
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
