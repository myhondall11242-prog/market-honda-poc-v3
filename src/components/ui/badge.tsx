import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center justify-center rounded-full border px-2.5 py-0.5 text-xs font-medium w-fit whitespace-nowrap shrink-0 [&>svg]:size-3 gap-1 [&>svg]:pointer-events-none focus-visible:border-[#814AC8] focus-visible:ring-[#814AC8]/30 focus-visible:ring-[3px] aria-invalid:ring-[#B3261E]/20 aria-invalid:border-[#B3261E] transition-[color,box-shadow] overflow-hidden",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-[#814AC8] text-[#FFFFFF] [a&]:hover:bg-[#6E3AB2]",
        secondary:
          "border-transparent bg-[#D9BBFF] text-[#12151B] [a&]:hover:bg-[#D9BBFF]/90",
        destructive:
          "border-transparent bg-[#B3261E] text-[#FFFFFF] [a&]:hover:bg-[#991F18] focus-visible:ring-[#B3261E]/20",
        outline:
          "border-[#D2D1D2] bg-[#FFFFFF] text-[#5F6168] [a&]:hover:border-[#814AC8] [a&]:hover:text-[#12151B]",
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
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "span"

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
