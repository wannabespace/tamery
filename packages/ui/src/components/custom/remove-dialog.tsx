import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@tamery/ui/components/alert-dialog'
import type { ReactNode } from 'react'
import { useRef, useState } from 'react'

const getSurvivors = (opener: Element | null) => {
  if (!(opener instanceof HTMLElement)) {
    return []
  }
  const root = opener.closest<HTMLElement>('[tabindex="-1"]')
  const label = opener.getAttribute('aria-label')
  const peers =
    root && label
      ? [
          ...root.querySelectorAll<HTMLElement>(
            `[aria-label="${CSS.escape(label)}"]`
          ),
        ]
      : [opener]
  const index = peers.indexOf(opener)
  return [
    ...peers.slice(index + 1),
    ...peers.slice(0, index).toReversed(),
    ...(root ? [root] : []),
  ]
}

interface RemoveDialogProps {
  action?: string
  description: ReactNode
  onClose: () => void
  onRemove: () => void
  open: boolean
  title: ReactNode
}

export const RemoveDialog = (props: RemoveDialogProps) => {
  const [shown, setShown] = useState(props)
  if (props.open && props !== shown) {
    setShown(props)
  }
  const isRemoving = useRef(false)
  const survivors = useRef<HTMLElement[]>([])
  const capture = (popup: HTMLDivElement | null) => {
    if (popup && !popup.contains(document.activeElement)) {
      isRemoving.current = false
      survivors.current = getSurvivors(document.activeElement)
    }
  }

  return (
    <AlertDialog
      open={props.open}
      onOpenChange={(open) => !open && props.onClose()}
      // WARN(race): Removes only after the fade, or a dialog inside the removed row unmounts mid-fade and focus falls to body.
      onOpenChangeComplete={(open) =>
        !open && isRemoving.current && shown.onRemove()
      }
    >
      <AlertDialogContent
        ref={capture}
        finalFocus={() => {
          const survivor =
            isRemoving.current &&
            survivors.current.find((element) => element.isConnected)
          if (survivor && survivor.tabIndex < 0) {
            survivor.focus({ preventScroll: true })
            return false
          }
          return survivor || true
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{shown.title}</AlertDialogTitle>
          <AlertDialogDescription>{shown.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel variant="outline">Cancel</AlertDialogCancel>
          <AlertDialogCancel
            variant="destructive"
            onClick={() => {
              isRemoving.current = true
            }}
          >
            {shown.action ?? 'Remove'}
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
