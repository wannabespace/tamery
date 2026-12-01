import { Dialog, DialogContent } from '@tamery/ui/components/dialog'
import { useState } from 'react'

import type { KeyKind } from './ai-key-form'
import { AiKeyForm } from './ai-key-form'

export const ReplaceKeyDialog = ({
  kind,
  onClose,
}: {
  kind: KeyKind | null
  onClose: () => void
}) => {
  const [shown, setShown] = useState<KeyKind | null>(null)
  if (kind && kind !== shown) {
    setShown(kind)
  }

  return (
    <Dialog
      open={!!kind}
      onOpenChange={(open) => !open && onClose()}
      onOpenChangeComplete={(open) => !open && setShown(null)}
    >
      {shown && (
        <DialogContent>
          <AiKeyForm kind={shown} replaces onSaved={onClose} />
        </DialogContent>
      )}
    </Dialog>
  )
}
