import type { WorkspaceRole } from '@tamery/shared/workspace'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@tamery/ui/components/alert-dialog'
import { useState } from 'react'

export interface MemberConfirmation {
  action: WorkspaceRole | 'leave' | 'remove'
  member: { id: string; name: string }
}

const COPY = {
  admin: {
    consequence:
      'stops being an owner and can no longer change the role of an owner or remove one.',
    title: 'Make Admin',
    verb: 'Make admin',
  },
  editor: {
    consequence:
      'stops being an owner and can no longer invite or manage members.',
    title: 'Make Editor',
    verb: 'Make editor',
  },
  leave: {
    consequence:
      'and its connections disappear from all your devices, and the shares you made of its tables stop working. Rejoining takes a new invitation.',
    title: 'Leave Workspace',
    verb: 'Leave',
  },
  owner: {
    consequence:
      'gets full control of this workspace, including changing your role or removing you.',
    title: 'Make Owner',
    verb: 'Make owner',
  },
  remove: {
    consequence:
      'loses this workspace and its connections on all their devices, and the shares they made of its tables stop working.',
    title: 'Remove Member',
    verb: 'Remove',
  },
  viewer: {
    consequence:
      'can still open and query its connections, but the shares they made of its tables stop working.',
    title: 'Make Viewer',
    verb: 'Make viewer',
  },
}

export const MemberConfirmDialog = ({
  confirmation,
  onCancel,
  onConfirm,
}: {
  confirmation: MemberConfirmation | null
  onCancel: () => void
  onConfirm: (confirmation: MemberConfirmation) => void
}) => {
  const [shown, setShown] = useState(confirmation)
  if (confirmation && confirmation !== shown) {
    setShown(confirmation)
  }

  return (
    <AlertDialog
      open={!!confirmation}
      onOpenChange={(open) => !open && onCancel()}
      onOpenChangeComplete={(open) => !open && setShown(null)}
    >
      {shown && (
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{COPY[shown.action].title}</AlertDialogTitle>
            <AlertDialogDescription>
              <span data-mask className="font-semibold">
                {shown.member.name}
              </span>{' '}
              {COPY[shown.action].consequence}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel variant="outline">Cancel</AlertDialogCancel>
            <AlertDialogCancel
              variant="destructive"
              onClick={() => confirmation && onConfirm(confirmation)}
            >
              {COPY[shown.action].verb}
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  )
}
