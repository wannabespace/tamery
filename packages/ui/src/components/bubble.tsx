import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { cn } from '@tamery/ui/utils/cn'
import type { VariantProps } from 'class-variance-authority'
import * as React from 'react'

import { bubbleReactionsVariants, bubbleVariants } from './bubble.utils'

const BubbleGroup = ({ className, ...props }: React.ComponentProps<'div'>) => (
  <div
    data-slot="bubble-group"
    className={cn('flex min-w-0 flex-col gap-2', className)}
    {...props}
  />
)

const Bubble = ({
  variant = 'default',
  align = 'start',
  className,
  ...props
}: React.ComponentProps<'div'> &
  VariantProps<typeof bubbleVariants> & {
    align?: 'start' | 'end'
  }) => (
  <div
    data-slot="bubble"
    data-variant={variant}
    data-align={align}
    className={cn(bubbleVariants({ variant }), className)}
    {...props}
  />
)

const BubbleContent = ({
  className,
  render,
  ...props
}: useRender.ComponentProps<'div'>) =>
  useRender({
    defaultTagName: 'div',
    props: mergeProps<'div'>(
      {
        className: cn(
          `[button,a]:focus-visible:focus-ring w-fit max-w-full min-w-0 overflow-hidden rounded-3xl border border-transparent px-3 py-2.5 text-sm/relaxed wrap-break-word group-data-[align=end]/bubble:self-end [button]:text-left [button,a]:transition-colors [button,a]:outline-none`,
          className
        ),
      },
      props
    ),
    render,
    state: {
      slot: 'bubble-content',
    },
  })

const BubbleReactions = ({
  side = 'bottom',
  align = 'end',
  className,
  ...props
}: React.ComponentProps<'div'> & {
  align?: 'start' | 'end'
  side?: 'top' | 'bottom'
}) => (
  <div
    data-slot="bubble-reactions"
    data-align={align}
    data-side={side}
    className={cn(bubbleReactionsVariants({ align, side }), className)}
    {...props}
  />
)

export { Bubble, BubbleContent, BubbleGroup, BubbleReactions }
