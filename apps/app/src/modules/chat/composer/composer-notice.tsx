import { Alert02Icon, Cancel01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from '@tamery/ui/components/alert'
import { IconButton } from '@tamery/ui/components/custom/icon-button'

import type { ComposerNotice } from './recorder'

export const ComposerNoticeAlert = ({
  notice,
  onDismiss,
}: {
  notice: ComposerNotice
  onDismiss: () => void
}) => (
  <Alert variant="error" className="mb-2">
    <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
    <AlertTitle>{notice.title}</AlertTitle>
    {notice.description && (
      <AlertDescription>{notice.description}</AlertDescription>
    )}
    <AlertAction>
      <IconButton
        icon={Cancel01Icon}
        label="Dismiss"
        size="icon-xs"
        variant="ghost-muted"
        onClick={onDismiss}
      />
    </AlertAction>
  </Alert>
)
