import { Button } from '@tamery/ui/components/button'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@tamery/ui/components/dialog'
import { Form, useAppForm } from '@tamery/ui/components/tanstack-form'
import { useMutation } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { z } from 'zod'

import { rpc } from '~/core/api/rpc'
import { runtime } from '~/core/runtime/runtime'
import { createWorkspace } from '~/core/workspace/create'
import type { Workspace } from '~/core/workspace/sync'

const schema = z.custom<{ name: string }>().and(
  z.object({
    name: z.string().regex(/\S/u, { error: 'Give the workspace a name.' }),
  })
)

const WorkspaceNameForm = ({
  workspace,
  onClose,
}: {
  workspace?: Workspace
  onClose: VoidFunction
}) => {
  const navigate = useNavigate()

  const { mutate, isPending: loading } = useMutation({
    meta: { event: workspace ? 'workspace_renamed' : 'workspace_created' },
    mutationFn: async (name: string) => {
      await (workspace
        ? rpc.RenameWorkspace.call({ name, workspaceId: workspace.id })
        : runtime.runPromise(createWorkspace(name)))
    },
    mutationKey: rpc.RenameWorkspace.key(),
    onSuccess: async () => {
      toast.success(workspace ? 'Workspace renamed' : 'Workspace created')
      onClose()
      if (!workspace) {
        await navigate({ to: '/' })
      }
    },
  })

  const form = useAppForm({
    defaultValues: { name: workspace?.name ?? '' },
    onSubmit: ({ value }) => mutate(value.name.trim()),
    validators: { onChange: schema, onMount: schema },
  })

  return (
    <Form form={form}>
      <DialogHeader>
        <DialogTitle>
          {workspace ? 'Rename workspace' : 'Create workspace'}
        </DialogTitle>
        <DialogDescription>
          {workspace
            ? 'Everyone in this workspace sees the new name.'
            : 'Workspaces keep your connections organized in separate groups.'}
        </DialogDescription>
      </DialogHeader>
      <form.AppField name="name">
        {(field) => (
          <field.Field>
            <field.Label>Name</field.Label>
            <field.Input autoFocus placeholder="My workspace" data-mask />
          </field.Field>
        )}
      </form.AppField>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <form.Subscribe
          selector={(state) => state.values.name.trim() !== workspace?.name}
        >
          {(changed) => (
            <Button type="submit" disabled={loading || !changed}>
              <LoadingContent loading={loading}>
                {workspace ? 'Rename' : 'Create'}
              </LoadingContent>
            </Button>
          )}
        </form.Subscribe>
      </DialogFooter>
    </Form>
  )
}

export const WorkspaceNameDialog = ({
  workspace,
  open,
  onOpenChange,
}: {
  workspace?: Workspace
  open: boolean
  onOpenChange: (open: boolean) => void
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent>
      <WorkspaceNameForm
        workspace={workspace}
        onClose={() => onOpenChange(false)}
      />
    </DialogContent>
  </Dialog>
)
