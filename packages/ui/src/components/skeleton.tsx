import { cn } from '@tamery/ui/utils/cn'

const Skeleton = ({ className, ...props }: React.ComponentProps<'span'>) => (
  <span
    data-slot="skeleton"
    className={cn('bg-foreground/10 block animate-pulse rounded-md', className)}
    {...props}
  />
)

export { Skeleton }
