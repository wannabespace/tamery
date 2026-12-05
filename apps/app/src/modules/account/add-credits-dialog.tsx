import { CREDIT_TOP_UP, topUpChargeCents } from '@tamery/shared/billing/credits'
import { Button } from '@tamery/ui/components/button'
import { ButtonGroup } from '@tamery/ui/components/button-group'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@tamery/ui/components/dialog'
import {
  NumberField,
  NumberFieldGroup,
  NumberFieldInput,
} from '@tamery/ui/components/number-field'
import { Form, useAppForm } from '@tamery/ui/components/tanstack-form'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { z } from 'zod'

import { rpc } from '~/lib/rpc'

import { formatDollars } from './format-dollars'
import { openStripe, stripeReturnUrl } from './stripe'

const FORM_ID = 'add-credits-form'

const defaultValues: { amount: number | null } = {
  amount: CREDIT_TOP_UP.amounts[1],
}

const schema = z.custom<{ amount: number | null }>().and(
  z.object({
    amount: z
      .number({ error: 'Enter an amount.' })
      .int({ error: 'Whole dollars only.' })
      .min(CREDIT_TOP_UP.min, {
        error: `At least ${formatDollars(CREDIT_TOP_UP.min)}.`,
      })
      .max(CREDIT_TOP_UP.max, {
        error: `At most ${formatDollars(CREDIT_TOP_UP.max)}.`,
      }),
  })
)

export const AddCreditsDialog = ({
  onCheckout,
}: {
  onCheckout: () => void
}) => {
  const [open, setOpen] = useState(false)
  const { isPending, mutate: checkout } = useMutation({
    meta: { event: 'ai_credits_checkout_started' },
    mutationFn: (dollars: number) =>
      rpc.TopUpCredits.call({
        amount: dollars,
        cancelUrl: stripeReturnUrl('ai'),
        successUrl: stripeReturnUrl('ai'),
      }),
    mutationKey: rpc.TopUpCredits.key(),
    onSuccess: (checkoutSession) => {
      setOpen(false)
      onCheckout()
      openStripe(checkoutSession)
    },
  })
  const form = useAppForm({
    defaultValues,
    onSubmit: ({ value }) => value.amount !== null && checkout(value.amount),
    validators: { onChange: schema, onMount: schema },
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" variant="outline" />}>
        Add credits
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add credits</DialogTitle>
          <DialogDescription>
            Credits pay for AI once the month&apos;s included amount is used, at
            what the model costs us. Each top-up adds a{' '}
            {CREDIT_TOP_UP.fee * 100}% fee. Credits never expire.
          </DialogDescription>
        </DialogHeader>
        <Form id={FORM_ID} form={form}>
          <form.AppField name="amount">
            {(field) => (
              <div className="flex flex-col gap-4">
                <ButtonGroup>
                  {CREDIT_TOP_UP.amounts.map((preset) => (
                    <Button
                      key={preset}
                      type="button"
                      variant={
                        field.state.value === preset ? 'default' : 'outline'
                      }
                      onClick={() => field.handleChange(preset)}
                    >
                      {formatDollars(preset)}
                    </Button>
                  ))}
                </ButtonGroup>
                <field.Field>
                  <field.Label>Amount in US dollars</field.Label>
                  <NumberField
                    id={field.name}
                    value={field.state.value}
                    min={CREDIT_TOP_UP.min}
                    max={CREDIT_TOP_UP.max}
                    step={1}
                    onValueChange={field.handleChange}
                  >
                    <NumberFieldGroup>
                      <NumberFieldInput onBlur={field.handleBlur} />
                    </NumberFieldGroup>
                  </NumberField>
                </field.Field>
              </div>
            )}
          </form.AppField>
        </Form>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>
            Cancel
          </DialogClose>
          <form.Subscribe selector={(state) => state.values.amount}>
            {(amount) => (
              <Button type="submit" form={FORM_ID} disabled={isPending}>
                <LoadingContent loading={isPending}>
                  {schema.safeParse({ amount }).success && amount !== null
                    ? `Pay ${formatDollars(topUpChargeCents(amount) / 100)}`
                    : 'Pay'}
                </LoadingContent>
              </Button>
            )}
          </form.Subscribe>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
