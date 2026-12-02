import { Dialog, DialogContent } from '@tamery/ui/components/dialog'
import { useState } from 'react'

import type { KeyKind } from './ai-key-form'
import { AiKeyForm } from './ai-key-form'

interface Replacing {
  baseUrl: string | null
  kind: KeyKind
  model: string | null
}

export const ReplaceKeyDialog = ({
  onClose,
  replacing,
}: {
  onClose: () => void
  replacing: Replacing | null
}) => {
  const [shown, setShown] = useState<Replacing | null>(null)
  if (replacing && replacing !== shown) {
    setShown(replacing)
  }

  return (
    <Dialog
      open={!!replacing}
      onOpenChange={(open) => !open && onClose()}
      onOpenChangeComplete={(open) => !open && setShown(null)}
    >
      {shown && (
        <DialogContent>
          <AiKeyForm
            baseUrl={shown.baseUrl}
            kind={shown.kind}
            model={shown.model}
            replaces
            onSaved={onClose}
          />
        </DialogContent>
      )}
    </Dialog>
  )
}
