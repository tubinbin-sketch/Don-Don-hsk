import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.tsx';
import { AppStoreProvider } from './context/AppStoreContext';
import { AppErrorBoundary } from './components/LazyErrorBoundary';
import { initClientErrorReporting } from './utils/clientErrorReporter';
import './index.css';
import { purgeLegacyDemoData } from './utils/storageService';
import { initPauseOffscreenAnimations } from './utils/pauseOffscreenAnimations';

import { cacheFirstVisitAssets } from './utils/firstVisitAssets';
import { registerSW } from 'virtual:pwa-register';

if (typeof window !== 'undefined') {
  // Remove sample data left by older versions before the app reads storage.
  purgeLegacyDemoData();
  if (import.meta.env.PROD) cacheFirstVisitAssets();
  registerSW({ immediate: true });

  window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    const reasonText = String(
      (event.reason as { message?: string })?.message ?? event.reason ?? ''
    );
    if (reasonText.includes('WebSocket closed without opened')) {
      event.preventDefault();
    }
  });

  initClientErrorReporting();
  initPauseOffscreenAnimations();
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <BrowserRouter>
      <AppStoreProvider>
        <App />
      </AppStoreProvider>
    </BrowserRouter>
  </AppErrorBoundary>
);

