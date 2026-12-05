import React from 'react';

export function TotemSplashScreen({ logoUrl }: { logoUrl?: string }) {
  const safeLogo = String(logoUrl || '').trim();

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-gradient-to-br from-slate-900 to-slate-800">
      {safeLogo ? (
        <img src={safeLogo} alt="" className="max-h-[30vh] max-w-[70vw] object-contain" />
      ) : (
        <div className="h-24 w-24 rounded-2xl bg-white/10" aria-hidden />
      )}
    </div>
  );
}
