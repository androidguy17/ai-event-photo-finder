import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border-[1.25px] border-ink px-2.5 py-1 text-xs font-semibold leading-none whitespace-nowrap text-ink",
  {
    variants: {
      variant: {
        default: "bg-butter shadow-brutal-xs",
        soft: "bg-lavender shadow-brutal-xs",
        mint: "bg-mint text-mint-ink shadow-brutal-xs",
        peach: "bg-peach shadow-brutal-xs",
        neutral: "bg-paper",
        outline: "bg-surface text-muted",
        warm: "bg-butter/75 text-warm",
        danger: "bg-danger-soft text-danger",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
