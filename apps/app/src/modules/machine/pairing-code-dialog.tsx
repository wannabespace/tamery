import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@tamery/ui/components/alert-dialog'
import { InlineCode } from '@tamery/ui/components/custom/inline-code'
import { usePopupValue } from '@tamery/ui/hooks/use-popup-value'
import { useRef } from 'react'
import { useSubscription } from 'seitu/react'

import { posthog } from '~/core/analytics/posthog'
import { machinePairingCodes } from '~/core/runtime/machine/pairing-codes'

export const PairingCodeDialog = () => {
  const pending = useSubscription(machinePairingCodes.store, {
    selector: (questions) => questions[0] ?? null,
  })
  const { shown, ...popup } = usePopupValue(pending)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const answer = (matched: boolean) => {
    pending?.answer(matched)
    posthog.capture('machine_pairing_code_answered', { matched })
  }

  return (
    <AlertDialog {...popup} onOpenChange={(open) => !open && answer(false)}>
      {shown && (
        <AlertDialogContent key={shown.id} initialFocus={cancelRef}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Did <span data-mask>{shown.name}</span> show{' '}
              <InlineCode>{shown.code}</InlineCode>?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Connect only if that computer showed this code when you allowed
              this browser there. Another code, or none, means someone may be
              between them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel ref={cancelRef}>Don’t Connect</AlertDialogCancel>
            <AlertDialogAction onClick={() => answer(true)}>
              It Showed This Code
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  )
}
