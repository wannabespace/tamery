import { cn } from '@tamery/ui/lib/utils'
import type { ComponentProps } from 'react'

export const InlineCode = ({ className, ...props }: ComponentProps<'code'>) => (
  <code
    className={cn(
      'rounded-md bg-current/10 px-1.5 py-0.5 font-mono text-[0.9em]',
      className
    )}
    {...props}
  />
)
