import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { Toaster } from 'sonner';
import { router } from './router';
import { AuthProvider } from './contexts/AuthContext';
import { CookieBanner } from './components/CookieBanner';
import '@studiotime/design-system/scoped.css';
import './index.css';
import './design-system/adoption.css';

// Deploy novo: o SW novo assume (skipWaiting+clientsClaim) mas a aba segue com o JS antigo; recarrega uma vez.
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  });
}

// After a deploy, an open tab still points at old hashed chunks (now 404): reload once to get the new index.
window.addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('chunkReloadAt') || 0);
  if (Date.now() - last < 10_000) return;
  sessionStorage.setItem('chunkReloadAt', String(Date.now()));
  window.location.reload();
});

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <AuthProvider>
      <RouterProvider router={router} />
      <Toaster position="top-right" richColors />
      <CookieBanner />
    </AuthProvider>
  </React.StrictMode>
);
