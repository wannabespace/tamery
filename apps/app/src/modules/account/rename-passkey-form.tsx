import { Button } from '@tamery/ui/components/button'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import { DialogFooter } from '@tamery/ui/components/dialog'
import { Form, useAppForm } from '@tamery/ui/components/tanstack-form'
import { useMutation } from '@tanstack/react-query'
import { z } from 'zod'

import { authClient } from '~/core/auth/auth'

const schema = z.custom<{ name: string }>().and(
  z.object({
    name: z.string().regex(/\S/u, { error: 'Give the passkey a name.' }),
  })
)

export const RenamePasskeyForm = ({
  currentName,
  id,
  onRenamed,
}: {
  currentName: string
  id: string
  onRenamed: () => void
}) => {
  const { mutate: rename, isPending } = useMutation({
    meta: { event: 'passkey_renamed' },
    mutationFn: (name: string) =>
      authClient.passkey.updatePasskey({
        fetchOptions: { throw: true },
        id,
        name,
      }),
    mutationKey: ['auth', 'rename-passkey'],
    onSuccess: onRenamed,
  })
  const form = useAppForm({
    defaultValues: { name: currentName },
    onSubmit: ({ value }) => rename(value.name.trim()),
    validators: { onChange: schema, onMount: schema },
  })

  return (
    <Form form={form}>
      <div className="flex flex-col gap-4">
        <form.AppField name="name">
          {(field) => (
            <field.Field>
              <field.Label>Name</field.Label>
              <field.Input autoFocus autoComplete="off" data-mask />
            </field.Field>
          )}
        </form.AppField>
        <DialogFooter>
          <form.Subscribe
            selector={(state) => state.values.name.trim() !== currentName}
          >
            {(changed) => (
              <Button type="submit" disabled={isPending || !changed}>
                <LoadingContent loading={isPending}>Save</LoadingContent>
              </Button>
            )}
          </form.Subscribe>
        </DialogFooter>
      </div>
    </Form>
  )
}
