import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
  isLoading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'secondary',
  size = 'md',
  icon,
  isLoading,
  disabled,
  className = '',
  ...props
}) => {
  const baseStyles = 'inline-flex items-center justify-center font-medium transition-all duration-150 rounded cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed select-none outline-none focus:ring-1 focus:ring-zinc-400';

  const sizeStyles = {
    xs: 'px-2 py-0.5 text-xs gap-1 h-6',
    sm: 'px-2.5 py-1 text-xs gap-1.5 h-7',
    md: 'px-3.5 py-1.5 text-xs gap-2 h-8',
    lg: 'px-4 py-2 text-sm gap-2 h-10',
  }[size];

  const variantStyles = {
    primary: 'bg-zinc-100 hover:bg-white text-zinc-950 font-semibold shadow-sm border border-zinc-200 active:bg-zinc-200',
    secondary: 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 active:bg-zinc-900',
    ghost: 'bg-transparent hover:bg-zinc-800/60 text-zinc-300 hover:text-white border border-transparent',
    danger: 'bg-red-950/50 hover:bg-red-900/60 text-red-200 border border-red-800/60',
    outline: 'bg-transparent hover:bg-zinc-800/40 text-zinc-300 border border-zinc-700',
  }[variant];

  return (
    <button
      className={`${baseStyles} ${sizeStyles} ${variantStyles} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <span className="w-3.5 h-3.5 border-2 border-zinc-400 border-t-transparent rounded-full animate-spin mr-1.5" />
      ) : (
        icon && <span className="flex items-center shrink-0">{icon}</span>
      )}
      {children}
    </button>
  );
};
