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
import { machineHostKeys } from '~/core/runtime/machine/host-keys'

export const HostKeyDialog = () => {
  const pending = useSubscription(machineHostKeys.store, {
    selector: (keys) => keys[0] ?? null,
  })
  const { shown, ...popup } = usePopupValue(pending)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const answer = (trusted: boolean) => {
    pending?.answer(trusted)
    posthog.capture('machine_host_key_answered', { trusted })
  }

  return (
    <AlertDialog {...popup} onOpenChange={(open) => !open && answer(false)}>
      {shown && (
        <AlertDialogContent key={shown.id} initialFocus={cancelRef}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Trust the SSH host <span data-mask>{shown.hostKey.host}</span>?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Its {shown.hostKey.keyType} key fingerprint is{' '}
              <InlineCode data-mask>{shown.hostKey.fingerprint}</InlineCode>.
              Connect only if this matches the server’s key. The machine adds it
              to <InlineCode>~/.ssh/known_hosts</InlineCode>.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel ref={cancelRef}>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="warning" onClick={() => answer(true)}>
              Trust and Connect
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  )
}
