import React from 'react';
import { Play, Image as ImageIcon, X } from 'lucide-react';
import { IdleConfig, IdleMediaItem } from './IdleScreenTab.types';

export const DEFAULT_IDLE: IdleConfig = {
  enabled: true,
  timeoutSeconds: 300,
  returnToHomeOnTouch: true,
  playAudio: false,
  playlist: [],
};
// --- Internal UI Components ---

export function CardSection({ title, icon, children }: { title: string, icon: React.ReactNode, children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-50 flex items-center gap-2">
        <div className="text-slate-400">{icon}</div>
        <h3 className="text-sm font-bold text-slate-900 uppercase tracking-widest">{title}</h3>
      </div>
      <div className="p-5">
        {children}
      </div>
    </div>
  );
}
export function OptionToggle({ icon, label, description, checked, onChange }: { icon: any, label: string, description: string, checked: boolean, onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-3 p-3 rounded-xl border border-transparent hover:border-slate-100 hover:bg-slate-50/50 transition-all cursor-pointer group">
      <div className={`mt-0.5 p-2 rounded-lg transition-colors ${checked ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-100 text-slate-400 group-hover:bg-slate-200'}`}>
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-slate-800">{label}</p>
        <p className="text-xs text-slate-500 font-medium truncate">{description}</p>
      </div>
      <input 
        type="checkbox" 
        className="mt-1.5 w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}
export function MediaCard({ item, onRemove, onDurationChange }: { item: IdleMediaItem, onRemove: () => void, onDurationChange: (v: number) => void }) {
  return (
    <div className="group rounded-2xl border border-slate-200 bg-white overflow-hidden transition-all hover:shadow-lg hover:border-slate-300">
      <div className="relative aspect-video w-full bg-slate-900 overflow-hidden">
        {item.type === 'video' ? (
          <video src={item.url} className="h-full w-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" muted />
        ) : (
          <img src={item.url} alt="screensaver" className="h-full w-full object-cover opacity-90 group-hover:opacity-100 transition-opacity" />
        )}
        
        {/* Type Badge */}
        <div className="absolute top-3 left-3 flex gap-2">
          <span className="px-2 py-1 rounded-lg bg-black/60 backdrop-blur-md text-white text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 border border-white/10">
            {item.type === 'video' ? <Play className="w-3 h-3 fill-current" /> : <ImageIcon className="w-3 h-3" />}
            {item.type === 'video' ? 'Vídeo' : 'Imagem'}
          </span>
        </div>

        {/* Remove Button */}
        <button
          type="button"
          onClick={onRemove}
          className="absolute top-3 right-3 h-8 w-8 rounded-xl bg-rose-500/90 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all hover:bg-rose-600 active:scale-90 shadow-lg"
          title="Remover mídia"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 bg-white">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
             <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Caminho do arquivo</p>
             <p className="text-xs font-medium text-slate-600 truncate italic">{item.key || 'Arquivo local'}</p>
          </div>
          
          {item.type === 'image' && (
            <div className="shrink-0 flex items-center gap-2 bg-slate-50 border border-slate-100 px-2 py-1 rounded-xl">
              <label className="text-[10px] font-bold text-slate-400 uppercase">Exibição</label>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={3}
                  max={120}
                  value={item.durationSeconds || 10}
                  onChange={(e) => onDurationChange(Number(e.target.value))}
                  className="w-10 bg-transparent text-xs font-black text-slate-900 outline-none border-b border-indigo-200 text-center"
                />
                <span className="text-[10px] font-bold text-slate-500 uppercase">s</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
