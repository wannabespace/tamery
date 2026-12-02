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
import { useState } from 'react'
import { z } from 'zod'

import { renameChat } from './rename-chat'

const FORM_ID = 'rename-chat-form'

const schema = z
  .custom<{ title: string }>()
  .and(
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
      renameChat(chat.id, value.title.trim())
      onDone()
    },
    validators: { onChange: schema, onMount: schema },
  })

  return (
    <>
      <DialogHeader>
        <DialogTitle>Rename chat</DialogTitle>
        <DialogDescription data-mask>{chat.title}</DialogDescription>
      </DialogHeader>
      <Form form={form} id={FORM_ID}>
        <form.AppField name="title">
          {(field) => (
            <field.Field>
              <field.Label>Name</field.Label>
              <field.Input autoFocus autoComplete="off" data-mask />
            </field.Field>
          )}
        </form.AppField>
      </Form>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <form.Subscribe
          selector={(state) => state.values.title.trim() !== chat.title}
        >
          {(changed) => (
            <Button type="submit" form={FORM_ID} disabled={!changed}>
              Rename
            </Button>
          )}
        </form.Subscribe>
      </DialogFooter>
    </>
  )
}

export const RenameChatDialog = ({
  chat,
  onClose,
}: {
  chat: { id: string; title: string } | null
  onClose: () => void
}) => {
  const [shown, setShown] = useState(chat)
  if (chat && chat !== shown) {
    setShown(chat)
  }
  return (
    <Dialog
      open={!!chat}
      onOpenChange={(open) => !open && onClose()}
      onOpenChangeComplete={(open) => !open && setShown(null)}
    >
      <DialogContent>
        {shown && (
          <RenameChatForm key={shown.id} chat={shown} onDone={onClose} />
        )}
      </DialogContent>
    </Dialog>
  )
}
