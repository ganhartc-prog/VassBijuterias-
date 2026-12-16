import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    console.warn('[VASS Preload] Falha ao pré-carregar recurso dinâmico:', event.payload);
  });

  if (
    import.meta.env.VITE_APP_TARGET !== 'admin' &&
    !window.location.pathname.startsWith('/admin')
  ) {
    let lastSwCheckAt = Date.now();
    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (!registration) {
          return;
        }
        const maybeCheckUpdate = () => {
          const now = Date.now();
          if (now - lastSwCheckAt < 5 * 60 * 1000) {
            return;
          }
          lastSwCheckAt = now;
          void registration.update().catch(() => undefined);
        };
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            maybeCheckUpdate();
          }
        });
        window.addEventListener('online', maybeCheckUpdate);
      },
    });
  }
}

createRoot(document.getElementById('root')!).render(<App />);
