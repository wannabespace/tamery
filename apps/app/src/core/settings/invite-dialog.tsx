import { Email } from '@tamery/shared/schemas'
import type { InvitableRole } from '@tamery/shared/workspace'
import { INVITABLE_ROLES } from '@tamery/shared/workspace'
import { Button } from '@tamery/ui/components/button'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@tamery/ui/components/dialog'
import { Form, useAppForm } from '@tamery/ui/components/tanstack-form'
import { useMutation } from '@tanstack/react-query'
import { Schema } from 'effect'
import { toast } from 'sonner'
import { z } from 'zod'

import { rpc } from '~/core/api/rpc'
import type { Workspace } from '~/core/workspace/sync'

import { RoleSelect } from './role-select'

interface Invite {
  email: string
  role: InvitableRole
}

const blankInvite: Invite = { email: '', role: 'editor' }

const schema = z.custom<Invite>().and(
  z.object({
    email: z
      .string()
      .trim()
      .refine(Schema.is(Email), {
        error: ({ input }) =>
          input === '' ? 'Enter an email.' : 'Enter a valid email.',
      }),
  })
)

const InviteForm = ({
  onInvited,
  workspace,
}: {
  onInvited: () => void
  workspace: Workspace
}) => {
  const invite = useMutation({
    meta: { event: 'workspace_member_invited' },
    mutationFn: ({ email, role }: Invite) =>
      rpc.InviteWorkspaceMember.call({
        email: email.trim(),
        role,
        workspaceId: workspace.id,
      }),
    mutationKey: rpc.InviteWorkspaceMember.key(),
    onSuccess: () => {
      toast.success('Invitation sent')
      onInvited()
    },
  })
  const form = useAppForm({
    defaultValues: blankInvite,
    onSubmit: ({ value }) => invite.mutate(value),
    validators: { onChange: schema, onMount: schema },
  })

  return (
    <Form form={form}>
      <DialogHeader>
        <DialogTitle>
          Invite to <span data-mask>{workspace.name}</span>
        </DialogTitle>
      </DialogHeader>
      <div className="flex gap-2">
        <form.AppField name="email">
          {(field) => (
            <field.Field>
              <field.Input
                autoFocus
                type="email"
                aria-label="Email"
                placeholder="Email"
                data-mask
              />
            </field.Field>
          )}
        </form.AppField>
        <form.AppField name="role">
          {(field) => (
            <RoleSelect
              label="Role"
              roles={INVITABLE_ROLES}
              size="default"
              value={field.state.value}
              onChange={field.handleChange}
            />
          )}
        </form.AppField>
      </div>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button type="submit" disabled={invite.isPending}>
          <LoadingContent loading={invite.isPending}>Invite</LoadingContent>
        </Button>
      </DialogFooter>
    </Form>
  )
}

export const InviteDialog = ({
  onInvited,
  onOpenChange,
  open,
  workspace,
}: {
  onInvited: () => void
  onOpenChange: (open: boolean) => void
  open: boolean
  workspace: Workspace
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent>
      <InviteForm
        workspace={workspace}
        onInvited={() => {
          onInvited()
          onOpenChange(false)
        }}
      />
    </DialogContent>
  </Dialog>
)
