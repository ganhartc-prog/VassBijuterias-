import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { attemptControlledChunkReload } from './utils/lazyImport';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    void attemptControlledChunkReload();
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
