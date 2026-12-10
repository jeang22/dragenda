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

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <AuthProvider>
      <RouterProvider router={router} />
      <Toaster position="top-right" richColors />
      <CookieBanner />
    </AuthProvider>
  </React.StrictMode>
);
