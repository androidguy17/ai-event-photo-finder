import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border-[1.5px] border-ink text-sm font-bold transition-[transform,box-shadow,background-color,color] duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:pointer-events-none disabled:opacity-50 select-none active:translate-x-[2px] active:translate-y-[2px] active:shadow-brutal-press",
  {
    variants: {
      variant: {
        default:
          "bg-butter text-ink shadow-brutal hover:bg-butter-hover font-display",
        secondary:
          "bg-lavender text-ink shadow-brutal-sm hover:bg-lavender-strong",
        soft:
          "bg-lavender text-ink shadow-brutal-sm hover:bg-lavender-strong",
        mint:
          "bg-mint text-mint-ink shadow-brutal-sm hover:bg-mint-strong/70 hover:text-ink",
        outline:
          "bg-surface text-ink shadow-brutal-sm hover:bg-lavender/50",
        ghost:
          "border-transparent shadow-none text-muted hover:bg-lavender/60 hover:text-ink active:translate-x-0 active:translate-y-0 active:shadow-none",
        destructive:
          "bg-danger text-white shadow-brutal-sm hover:bg-danger/90",
        "destructive-outline":
          "bg-danger-soft text-danger shadow-brutal-sm hover:bg-danger/15",
      },
      size: {
        default: "min-h-[44px] px-4 py-2.5",
        sm: "min-h-[40px] sm:min-h-[34px] rounded-full border-[1.25px] px-3.5 py-1.5 text-xs shadow-brutal-xs",
        lg: "min-h-[48px] px-5 py-3 text-[15px]",
        icon: "h-11 w-11 sm:h-10 sm:w-10 rounded-xl shadow-brutal-xs",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
);
Button.displayName = "Button";

export { Button, buttonVariants };
