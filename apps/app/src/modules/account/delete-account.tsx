import { Delete02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Button } from '@tamery/ui/components/button'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@tamery/ui/components/dialog'
import { Form, useAppForm } from '@tamery/ui/components/tanstack-form'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import { authClient, fullSignOut } from '~/core/auth/auth'

export const DeleteAccount = () => {
  const [open, setOpen] = useState(false)
  const { mutate, isPending } = useMutation({
    meta: { event: 'account_deleted' },
    mutationFn: () => authClient.deleteUser({ fetchOptions: { throw: true } }),
    mutationKey: ['auth', 'delete-account'],
    onSuccess: async () => {
      toast.success('Account deleted successfully')
      await fullSignOut()
    },
  })
  const form = useAppForm({
    defaultValues: { confirmation: '' },
    onSubmit: () => mutate(),
  })

  return (
    <SettingsGroup title="Account">
      <SettingsRow
        title="Delete account"
        description="Removes your account and all of its data for good."
      >
        <Dialog
          open={open}
          onOpenChange={setOpen}
          onOpenChangeComplete={(nextOpen) => !nextOpen && form.reset()}
        >
          <DialogTrigger render={<Button variant="destructive" size="sm" />}>
            Delete
          </DialogTrigger>
          <DialogContent className="sm:max-w-sm">
            <Form form={form}>
              <DialogHeader>
                <DialogTitle>Delete account</DialogTitle>
                <DialogDescription>
                  Your account, subscription, settings and sessions are removed,
                  and our copy of your data is erased after 90 days. This cannot
                  be undone.
                </DialogDescription>
              </DialogHeader>
              <form.AppField name="confirmation">
                {(field) => (
                  <field.Field>
                    <field.Label>
                      Type <span className="font-mono">delete</span> to confirm
                    </field.Label>
                    <field.Input
                      placeholder="delete"
                      disabled={isPending}
                      autoComplete="off"
                      autoFocus
                    />
                  </field.Field>
                )}
              </form.AppField>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => setOpen(false)}
                >
                  Cancel
                </Button>
                <form.Subscribe
                  selector={(state) => state.values.confirmation === 'delete'}
                >
                  {(confirmed) => (
                    <Button
                      type="submit"
                      variant="destructive"
                      disabled={!confirmed || isPending}
                    >
                      <LoadingContent loading={isPending}>
                        <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} />
                        Delete account
                      </LoadingContent>
                    </Button>
                  )}
                </form.Subscribe>
              </DialogFooter>
            </Form>
          </DialogContent>
        </Dialog>
      </SettingsRow>
    </SettingsGroup>
  )
}
