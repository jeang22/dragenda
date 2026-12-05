import React from 'react';
import { User, X } from 'lucide-react';

export function CustomerDrawer({ customerDrawerOpen, setCustomerDrawerOpen, pp, renderCustomerPanelCard }: { customerDrawerOpen: boolean; setCustomerDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>; pp: import("@/agenda/profile/profiles").AgendaPublicPagePreset; renderCustomerPanelCard: (variant: "drawer" | "navbar") => React.JSX.Element }) {
  return (
<>{customerDrawerOpen ? (
        <div className="fixed inset-0 z-[140] flex justify-end">
          <button
            type="button"
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setCustomerDrawerOpen(false)}
            aria-label="Fechar"
          />
          <div className="relative h-full w-full max-w-[380px] bg-white border-l border-slate-100 shadow-[rgba(0,0,0,0.1)_0px_0px_40px] flex flex-col animate-in slide-in-from-right duration-500">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div className="font-black text-slate-900 text-xl flex items-center gap-3"><User size={24} className="text-rose-500"/> {pp.clientArea}</div>
              <button
                type="button"
                className="w-10 h-10 rounded-full bg-slate-50 text-slate-500 flex items-center justify-center hover:bg-slate-100 transition-colors border border-slate-200 shadow-sm"
                onClick={() => setCustomerDrawerOpen(false)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1">
              {renderCustomerPanelCard('drawer')}
            </div>
          </div>
        </div>
      ) : null}</>
  );
}
