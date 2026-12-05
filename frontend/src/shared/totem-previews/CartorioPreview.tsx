import type { ReactNode } from 'react';
import { Shield } from 'lucide-react';

import { cartorioIconForLabel, normalizeMediaUrl } from '@/totem/ui/CartorioLayout';

export function CartorioPreviewLayout(props: {
  title: string;
  subtitle: string;
  backgroundColor: string;
  backgroundImage?: string;
  logoUrl?: string;
  onBack?: () => void;
  children?: ReactNode;
}) {
  const bgImg = normalizeMediaUrl(props.backgroundImage);
  const logo = normalizeMediaUrl(props.logoUrl);

  return (
    <div
      className="h-full w-full relative overflow-hidden font-sans"
      style={{
        backgroundColor: props.backgroundColor,
        ...(bgImg
          ? {
              backgroundImage: `url(${bgImg})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              backgroundRepeat: 'no-repeat',
            }
          : null),
      }}
    >
      {props.onBack ? (
        <button
          type="button"
          onClick={props.onBack}
          className="absolute top-6 left-6 z-20 rounded-xl bg-white/15 hover:bg-white/20 text-white font-semibold px-4 py-2 backdrop-blur-sm border border-white/20"
        >
          Voltar
        </button>
      ) : null}

      <div className="relative z-10 h-full w-full flex flex-col items-center">
        <div className="pt-10 px-8 text-center text-white w-full max-w-3xl">
          <div className="mx-auto mb-5 flex items-center justify-center text-white">
            {logo ? (
              <img src={logo} alt="Logo" className="w-[600px] max-w-full h-auto object-contain" />
            ) : (
              <Shield className="h-14 w-14" strokeWidth={1.8} />
            )}
          </div>

          <h1 className="text-4xl font-bold leading-tight drop-shadow-sm">{props.title}</h1>
          <p className="mt-2 text-lg leading-snug text-white/95 drop-shadow-sm">{props.subtitle}</p>
        </div>

        <div className="flex-1 w-full flex items-start justify-center pt-10 px-8">
          <div className="w-full max-w-xl">{props.children}</div>
        </div>
      </div>

      <div className="absolute inset-0 bg-black/10 pointer-events-none" aria-hidden />
    </div>
  );
}

export function CartorioPreviewCard(props: { label: string; iconLabel?: string; disabled?: boolean }) {
  const Icon = cartorioIconForLabel(props.iconLabel ?? props.label);
  return (
    <div className="bg-white/95 rounded-2xl border border-slate-200 shadow-sm min-h-[150px] px-6 py-6 flex flex-col items-center justify-center">
      <div className="text-slate-700 mb-4">
        <Icon className="h-10 w-10" strokeWidth={1.8} />
      </div>
      <div className="text-center w-full">
        <span className="block text-xl font-semibold leading-tight text-slate-900">{props.label}</span>
      </div>
    </div>
  );
}
