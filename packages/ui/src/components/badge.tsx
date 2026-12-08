import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { cn } from '@tamery/ui/utils/cn'
import type { VariantProps } from 'class-variance-authority'

import { badgeVariants } from './badge.utils'

const Badge = ({
  className,
  size = 'default',
  variant = 'default',
  render,
  ...props
}: useRender.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) =>
  useRender({
    defaultTagName: 'span',
    props: mergeProps<'span'>(
      {
        className: cn(badgeVariants({ size, variant }), className),
      },
      props
    ),
    render,
    state: {
      size,
      slot: 'badge',
      variant,
    },
  })

export { Badge }
