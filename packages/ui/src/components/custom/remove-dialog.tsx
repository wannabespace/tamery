import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@tamery/ui/components/alert-dialog'
import { useFocusSurvivor } from '@tamery/ui/hooks/use-focus-survivor'
import type { ReactNode } from 'react'
import { useRef, useState } from 'react'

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
  const { capture, getSurvivor } = useFocusSurvivor()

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
        ref={(popup) => {
          if (popup && !popup.contains(document.activeElement)) {
            isRemoving.current = false
          }
          capture(popup)
        }}
        finalFocus={() => {
          const survivor = isRemoving.current && getSurvivor()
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
