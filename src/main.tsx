import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (
  typeof window !== 'undefined' &&
  import.meta.env.VITE_APP_TARGET !== 'admin' &&
  !window.location.pathname.startsWith('/admin')
) {
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(<App />);
