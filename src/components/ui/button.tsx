import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold tracking-normal transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-[#814AC8] focus-visible:ring-[#814AC8]/30 focus-visible:ring-[3px] aria-invalid:ring-[#B3261E]/20 aria-invalid:border-[#B3261E]",
  {
    variants: {
      variant: {
        default:
          "bg-[#814AC8] text-[#FFFFFF] hover:bg-[#6E3AB2]",
        destructive:
          "bg-[#B3261E] text-[#FFFFFF] hover:bg-[#991F18] focus-visible:ring-[#B3261E]/20",
        outline:
          "border border-[#D2D1D2] bg-[#FFFFFF] text-[#12151B] hover:border-[#814AC8] hover:bg-[#F3F3F3]",
        secondary:
          "bg-[#F3F3F3] text-[#12151B] hover:bg-[#E6E6E8]",
        ghost:
          "text-[#12151B] hover:bg-[#F3F3F3]",
        link: "text-[#814AC8] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        sm: "h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-10 rounded-md px-6 has-[>svg]:px-4",
        icon: "size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : "button"

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
