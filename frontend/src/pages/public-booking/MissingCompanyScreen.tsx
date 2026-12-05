import { AlertCircle } from 'lucide-react';

export function MissingCompanyScreen() {
  return (
<div className="flex h-screen items-center justify-center bg-slate-50">
      <div className="text-center">
        <div className="w-16 h-16 rounded-2xl bg-white border border-slate-100 flex items-center justify-center mx-auto mb-4 shadow-sm">
          <AlertCircle className="text-slate-400" size={28} />
        </div>
        <p className="text-slate-500 font-medium">Empresa não encontrada.</p>
      </div>
    </div>
  );
}
