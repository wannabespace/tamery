import { ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Button } from '@tamery/ui/components/button'

export const DrillInButton = ({
  label,
  onOpen,
}: {
  label: string
  onOpen: () => void
}) => (
  <Button
    className="-my-0.5 ml-auto"
    variant="ghost-muted"
    size="icon-2xs"
    aria-label={label}
    tabIndex={-1}
    onPointerDown={(event) => {
      event.preventDefault()
      event.stopPropagation()
    }}
    onClick={(event) => {
      event.stopPropagation()
      onOpen()
    }}
  >
    <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} />
  </Button>
)
