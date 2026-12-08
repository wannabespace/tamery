import {
  SUPPORT_FAILED_MESSAGE,
  SUPPORT_SENT_MESSAGE,
} from '@tamery/shared/constants'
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
import { toast } from 'sonner'
import { z } from 'zod'

import { rpc } from '~/core/api/rpc'

const schema = z.custom<{ message: string }>().and(
  z.object({
    message: z.string().regex(/\S/u, { error: 'Write a message.' }),
  })
)

export const SupportDialog = ({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) => {
  const { mutate: sendSupport, isPending: loading } = useMutation(
    rpc.ContactSupport.mutationOptions({
      meta: { event: 'support_message_sent' },
      onError: (err) => {
        console.error(err)
        toast.error(SUPPORT_FAILED_MESSAGE)
      },
      onSuccess: () => {
        toast.success(SUPPORT_SENT_MESSAGE)
        onOpenChange(false)
      },
    })
  )

  const form = useAppForm({
    defaultValues: { message: '' },
    onSubmit: ({ value }) => sendSupport(value),
    validators: { onChange: schema, onMount: schema },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(nextOpen) => !nextOpen && form.reset()}
    >
      <DialogContent>
        <Form form={form}>
          <DialogHeader>
            <DialogTitle>Contact Support</DialogTitle>
            <DialogDescription>
              Have a question, suggestion, or need assistance? We&apos;re here
              to listen!
            </DialogDescription>
          </DialogHeader>
          <form.AppField name="message">
            {(field) => (
              <field.Field>
                <field.Label>Message</field.Label>
                <field.Textarea
                  placeholder="Type any message you'd like to send us"
                  className="min-h-48"
                  data-mask
                />
              </field.Field>
            )}
          </form.AppField>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>
              Cancel
            </DialogClose>
            <Button type="submit" disabled={loading}>
              <LoadingContent loading={loading}>Send</LoadingContent>
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
