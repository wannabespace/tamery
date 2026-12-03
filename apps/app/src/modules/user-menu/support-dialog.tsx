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
import { Field, FieldLabel } from '@tamery/ui/components/field'
import { Textarea } from '@tamery/ui/components/textarea'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import { rpc } from '~/lib/rpc'

export const SupportDialog = ({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) => {
  const [message, setMessage] = useState('')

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

  const handleSubmit = (e: React.SubmitEvent) => {
    e.preventDefault()
    sendSupport({ message })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(nextOpen) => !nextOpen && setMessage('')}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Contact Support</DialogTitle>
          <DialogDescription>
            Have a question, suggestion, or need assistance? We&apos;re here to
            listen!
          </DialogDescription>
        </DialogHeader>
        <div>
          <form id="support-form" onSubmit={handleSubmit}>
            <Field>
              <FieldLabel htmlFor="support-message">Message</FieldLabel>
              <Textarea
                id="support-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Type any message you'd like to send us"
                className="min-h-48"
              />
            </Field>
          </form>
        </div>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>
            Cancel
          </DialogClose>
          <Button
            type="submit"
            form="support-form"
            disabled={loading || !message}
          >
            <LoadingContent loading={loading}>Send</LoadingContent>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
