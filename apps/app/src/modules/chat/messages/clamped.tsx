import { Button } from '@tamery/ui/components/button'
import { cn } from '@tamery/ui/lib/utils'
import type { ReactNode } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'

const HEIGHTS = { short: 'max-h-16', tall: 'max-h-56' } as const

export const Clamped = ({
  children,
  height = 'tall',
}: {
  children: ReactNode
  height?: keyof typeof HEIGHTS
}) => {
  const ref = useRef<HTMLDivElement>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [isLong, setIsLong] = useState(false)

  useLayoutEffect(() => {
    const box = ref.current
    if (!box || isOpen || !children) {
      return
    }
    const measure = () => setIsLong(box.scrollHeight > box.clientHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [isOpen, children])

  return (
    <>
      <div
        ref={ref}
        className={cn(
          'w-full',
          !isOpen && ['overflow-hidden', HEIGHTS[height]]
        )}
      >
        {children}
      </div>
      {isLong && (
        <Button
          variant="link-muted"
          size="xs"
          onClick={() => setIsOpen((open) => !open)}
        >
          {isOpen ? 'Show less' : 'Show more'}
        </Button>
      )}
    </>
  )
}
