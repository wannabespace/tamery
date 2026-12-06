import { Button } from '@tamery/ui/components/button'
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
import { usePopupValue } from '@tamery/ui/hooks/use-popup-value'
import { z } from 'zod'

import { chatActions } from './chat-actions'

const schema = z.custom<{ title: string }>().and(
  z.object({
    title: z.string().regex(/\S/u, { error: 'Give the chat a name.' }),
  })
)

const RenameChatForm = ({
  chat,
  onDone,
}: {
  chat: { id: string; title: string }
  onDone: VoidFunction
}) => {
  const form = useAppForm({
    defaultValues: { title: chat.title },
    onSubmit: ({ value }) => {
      chatActions.rename(chat.id, value.title.trim())
      onDone()
    },
    validators: { onChange: schema, onMount: schema },
  })

  return (
    <Form form={form}>
      <DialogHeader>
        <DialogTitle>Rename chat</DialogTitle>
        <DialogDescription data-mask>{chat.title}</DialogDescription>
      </DialogHeader>
      <form.AppField name="title">
        {(field) => (
          <field.Field>
            <field.Label>Name</field.Label>
            <field.Input autoFocus autoComplete="off" data-mask />
          </field.Field>
        )}
      </form.AppField>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <form.Subscribe
          selector={(state) => state.values.title.trim() !== chat.title}
        >
          {(changed) => (
            <Button type="submit" disabled={!changed}>
              Rename
            </Button>
          )}
        </form.Subscribe>
      </DialogFooter>
    </Form>
  )
}

export const RenameChatDialog = ({
  chat,
  onClose,
}: {
  chat: { id: string; title: string } | null
  onClose: () => void
}) => {
  const { shown, ...popup } = usePopupValue(chat)
  return (
    <Dialog {...popup} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {shown && (
          <RenameChatForm key={shown.id} chat={shown} onDone={onClose} />
        )}
      </DialogContent>
    </Dialog>
  )
}
