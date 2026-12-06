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
import { usePopupValue } from '@tamery/ui/hooks/use-popup-value'
import type { ReactNode } from 'react'
import { useRef } from 'react'

interface RemoveDialogProps {
  action?: string
  description: ReactNode
  onClose: () => void
  onRemove: () => void
  open: boolean
  title: ReactNode
}

export const RemoveDialog = (props: RemoveDialogProps) => {
  const { onOpenChangeComplete, shown, ...popup } = usePopupValue(
    props.open ? props : null
  )
  const isRemoving = useRef(false)
  const { capture, getSurvivor } = useFocusSurvivor()

  return (
    <AlertDialog
      {...popup}
      onOpenChange={(open) => !open && props.onClose()}
      // WARN(race): Removes only after the fade, or a dialog inside the removed row unmounts mid-fade and focus falls to body.
      onOpenChangeComplete={(open) => {
        if (!open && isRemoving.current) {
          shown?.onRemove()
        }
        onOpenChangeComplete(open)
      }}
    >
      {shown && (
        <AlertDialogContent
          ref={(content) => {
            if (content && !content.contains(document.activeElement)) {
              isRemoving.current = false
            }
            capture(content)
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
      )}
    </AlertDialog>
  )
}
