import { Dialog, DialogContent } from '@tamery/ui/components/dialog'
import { useState } from 'react'

import type { KeyKind } from './ai-key-form'
import { AiKeyForm } from './ai-key-form'

export const AiKeyDialog = ({
  kind,
  onClose,
  replaces,
}: {
  kind: KeyKind | null
  onClose: () => void
  replaces: boolean
}) => {
  const [shown, setShown] = useState<{
    kind: KeyKind
    replaces: boolean
  } | null>(null)
  // WARN(race): Saving a key turns it into a replacement while the dialog still fades, so the mode is copied with the kind.
  if (kind && kind !== shown?.kind) {
    setShown({ kind, replaces })
  }

  return (
    <Dialog
      open={!!kind}
      onOpenChange={(open) => !open && onClose()}
      onOpenChangeComplete={(open) => !open && setShown(null)}
    >
      {shown && (
        <DialogContent>
          <AiKeyForm onSaved={onClose} {...shown} />
        </DialogContent>
      )}
    </Dialog>
  )
}
