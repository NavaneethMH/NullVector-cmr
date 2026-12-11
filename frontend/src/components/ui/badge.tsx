import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider transition-colors",
  {
    variants: {
      variant: {
        default: "border-primary/30 bg-primary/10 text-emerald-300",
        secondary: "border-border bg-secondary text-secondary-foreground",
        outline: "border-border text-muted-foreground",
        destructive: "border-rose-500/30 bg-rose-500/10 text-rose-300",
        warning: "border-amber-500/30 bg-amber-500/10 text-amber-300",
        cyan: "border-cyan-500/30 bg-cyan-500/10 text-cyan-300",
        critical: "border-rose-500/40 bg-rose-500/15 text-rose-300",
        high: "border-orange-500/40 bg-orange-500/15 text-orange-300",
        medium: "border-yellow-500/40 bg-yellow-500/15 text-yellow-300",
        low: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export function RiskBadge({ level, className }: { level?: string | null; className?: string }) {
  const l = (level || "unassessed").toLowerCase();
  const variant =
    l === "critical" ? "critical" : l === "high" ? "high" : l === "medium" ? "medium" : l === "low" ? "low" : "outline";
  return (
    <Badge variant={variant as never} className={className}>
      {l}
    </Badge>
  );
}

export { Badge, badgeVariants };