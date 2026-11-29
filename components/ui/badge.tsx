import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold tracking-wide transition-colors focus:outline-none focus:ring-1 focus:ring-ring select-none",
  {
    variants: {
      variant: {
        default:
          "bg-neutral-900 text-white",
        secondary:
          "bg-neutral-100 text-neutral-700 border border-neutral-200/60",
        destructive:
          "bg-red-50 text-red-600 border border-red-200/60",
        outline:
          "text-neutral-700 border border-neutral-200 bg-white",
        success:
          "bg-emerald-50 text-emerald-700 border border-emerald-200/60",
        warning:
          "bg-amber-50 text-amber-700 border border-amber-200/60",
        info:
          "bg-sky-50 text-sky-700 border border-sky-200/60",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
