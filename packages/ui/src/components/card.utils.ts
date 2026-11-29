import { cva } from 'class-variance-authority'

export const cardClass =
  'bg-popover ring-foreground/4 rounded-xl shadow-xs ring'

export const insetCardVariants = cva(
  'bg-background ring-foreground/4 rounded-xl ring',
  {
    defaultVariants: { size: 'default' },
    variants: { size: { default: 'p-2', flush: '' } },
  }
)
