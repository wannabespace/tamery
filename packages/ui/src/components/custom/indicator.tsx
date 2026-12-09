import { cn } from '@tamery/ui/utils/cn'

export const Indicator = ({
  className,
  ...props
}: React.ComponentProps<'span'>) => (
  <span
    className={cn(
      `bg-primary absolute -top-1 -right-1 size-2 rounded-full`,
      className
    )}
    {...props}
  />
)
