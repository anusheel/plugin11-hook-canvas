import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils.ts';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/20 disabled:pointer-events-none disabled:opacity-50 cursor-pointer select-none',
  {
    variants: {
      variant: {
        default:
          'bg-[#09090b] text-white shadow-[0_1px_2px_rgba(9,9,11,0.12)] hover:bg-zinc-800 active:scale-[0.99]',
        secondary:
          'bg-zinc-100 text-zinc-900 hover:bg-zinc-200/80 border border-transparent',
        outline:
          'border border-[#e4e4e7] bg-white text-zinc-900 shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-zinc-50 hover:border-zinc-300',
        ghost: 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900',
        destructive:
          'bg-rose-600 text-white shadow-xs hover:bg-rose-700',
        subtle:
          'bg-zinc-50 text-zinc-700 border border-[#e4e4e7] hover:bg-zinc-100 hover:text-zinc-950',
      },
      size: {
        default: 'h-8 px-3 py-1.5',
        sm: 'h-7 rounded-md px-2.5 text-[11px]',
        lg: 'h-9 rounded-lg px-4 text-xs',
        icon: 'h-8 w-8 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
);
Button.displayName = 'Button';

export { buttonVariants };
