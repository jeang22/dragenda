import { memo, ReactNode, InputHTMLAttributes, SelectHTMLAttributes } from 'react';

type BaseProps = {
  label?: string;
  className?: string;
  children?: ReactNode;
};

type InputProps = BaseProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> &
  Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> & {
    type?: 'text' | 'email' | 'password' | 'select';
    onChange?: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
  };

const baseClass = 'w-full rounded-xl border-2 border-slate-200 bg-white px-4 py-2 text-slate-900 placeholder-slate-400 transition focus:border-primary focus:ring-2 focus:ring-indigo-100 focus:outline-none';

function ModernInputComponent({
  label,
  type = 'text',
  onChange,
  className = '',
  children,
  ...props
}: InputProps) {
  return (
    <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
      {label}
      {type === 'select' ? (
        <select onChange={onChange} className={`${baseClass} ${className}`} {...(props as SelectHTMLAttributes<HTMLSelectElement>)}>
          {children}
        </select>
      ) : (
        <input
          type={type}
          onChange={onChange}
          className={`${baseClass} ${className}`}
          {...(props as InputHTMLAttributes<HTMLInputElement>)}
        />
      )}
    </label>
  );
}

export const ModernInput = memo(ModernInputComponent);
