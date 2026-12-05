export const Badge = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <span className={`inline-flex items-center px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest box-border ${className}`}>
    {children}
  </span>
);

export const Card = ({ children, className = "", ...props }: React.PropsWithChildren<React.HTMLAttributes<HTMLDivElement>>) => (
  <div
    {...props}
    className={`bg-white rounded-[1.5rem] sm:rounded-[2rem] border border-slate-100 shadow-[0_8px_30px_rgb(0,0,0,0.04)] transition-all duration-300 box-border w-full max-w-full ${className}`}
  >
    {children}
  </div>
);

export const Input = ({ className = "", ...props }: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input
    {...props}
    className={`w-full h-12 px-4 sm:px-5 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-medium text-slate-800 outline-none focus:ring-4 focus:ring-rose-500/10 focus:border-rose-400 transition-all placeholder:text-slate-400 box-border ${className}`}
  />
);
