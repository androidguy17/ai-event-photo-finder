import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:pointer-events-none disabled:opacity-50 active:scale-[0.99] select-none",
  {
    variants: {
      variant: {
        default: "bg-accent text-accent-foreground shadow-sm hover:bg-accent-hover",
        secondary: "bg-secondary text-secondary-foreground hover:bg-stoneborder/80",
        soft: "bg-accent-soft text-accent hover:bg-accent/15",
        outline:
          "border border-stoneborder bg-surface text-ink shadow-xs hover:bg-paper hover:border-ink/25",
        ghost: "text-muted hover:bg-secondary hover:text-ink",
        destructive: "bg-danger text-white shadow-sm hover:bg-danger/90",
        "destructive-outline":
          "border border-danger-border bg-danger-soft text-danger hover:bg-danger/10",
      },
      size: {
        default: "min-h-[44px] px-4 py-2.5",
        sm: "min-h-[44px] sm:min-h-[36px] rounded-lg px-3 py-1.5 text-xs",
        lg: "min-h-[48px] px-6 py-3 text-[15px]",
        icon: "h-11 w-11 sm:h-10 sm:w-10 rounded-xl",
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
