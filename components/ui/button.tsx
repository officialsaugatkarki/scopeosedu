import { Button as ButtonPrimitive } from '@base-ui/react/button'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding text-[14px] font-medium whitespace-nowrap transition-all duration-150 outline-none select-none focus-visible:border-[#29292D] focus-visible:ring-2 focus-visible:ring-[#29292D]/20 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-[#17171A] text-white hover:bg-[#29292D] shadow-[0_6px_18px_rgba(23,23,26,0.16)]',
        outline:
          'border-white/90 bg-white/75 backdrop-blur-md text-[#29292D] hover:bg-white shadow-[0_4px_14px_rgba(23,23,26,0.06)]',
        secondary:
          'bg-[#EEEDEF]/85 text-[#29292D] hover:bg-[#E4E2E7] border-[#D9D7DC]/50',
        ghost:
          'text-[#5D5B62] hover:bg-white/65 hover:text-[#17171A]',
        destructive:
          'bg-[#F9EFEF] border-[#E8CDCD] text-[#7D2C2C] hover:bg-[#F3E2E2]',
        link: 'text-[#17171A] underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 gap-1.5 px-4',
        xs: "h-7 gap-1 px-2.5 text-[12px] [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 px-3.5 text-[13px] [&_svg:not([class*='size-'])]:size-3.5",
        lg: 'h-11 gap-2 px-6 text-[14.5px]',
        icon: 'size-9',
        'icon-xs': "size-7 [&_svg:not([class*='size-'])]:size-3",
        'icon-sm': 'size-8',
        'icon-lg': 'size-11',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant = 'default',
  size = 'default',
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
