import { Dialog, DialogContent } from '@tamery/ui/components/dialog'
import { usePopupValue } from '@tamery/ui/hooks/use-popup-value'

import type { AiProvider } from '~/core/user/ai-providers'

import type { KeyKind } from './ai-key-form'
import { AiKeyForm } from './ai-key-form'

export interface Editing {
  kind: KeyKind
  provider: AiProvider
}

export const EditAiProviderDialog = ({
  editing,
  onClose,
}: {
  editing: Editing | null
  onClose: () => void
}) => {
  const { shown, ...popup } = usePopupValue(editing)

  return (
    <Dialog {...popup} onOpenChange={(open) => !open && onClose()}>
      {shown && (
        <DialogContent>
          <AiKeyForm
            kind={shown.kind}
            provider={shown.provider}
            onSaved={onClose}
          />
        </DialogContent>
      )}
    </Dialog>
  )
}
