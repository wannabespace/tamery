import { Dialog, DialogContent } from '@tamery/ui/components/dialog'
import { usePopupValue } from '@tamery/ui/hooks/use-popup-value'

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
  const { shown, ...popup } = usePopupValue(replacing)

  return (
    <Dialog {...popup} onOpenChange={(open) => !open && onClose()}>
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
