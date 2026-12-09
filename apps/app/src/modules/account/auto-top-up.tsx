import { Alert02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { GetCredits } from '@tamery/api-contract/billing/get-credits'
import { CREDIT_TOP_UP, topUpChargeCents } from '@tamery/shared/billing/credits'
import { Alert, AlertDescription } from '@tamery/ui/components/alert'
import { Button } from '@tamery/ui/components/button'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import { SettingsRow } from '@tamery/ui/components/custom/settings-group'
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
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@tamery/ui/components/number-field'
import { Form, useAppForm } from '@tamery/ui/components/tanstack-form'
import { useMutation } from '@tanstack/react-query'
import type { Rpc } from 'effect/rpc'
import { useState } from 'react'
import { z } from 'zod'

import { queryClient } from '~/core/api/query-client'
import { rpc } from '~/core/api/rpc'
import { whenValid } from '~/utils/form'

import { formatDollars } from './format-dollars'

type Settings = Rpc.Success<typeof GetCredits>['autoTopUp']

interface Draft {
  amount: number | null
  threshold: number | null
}

const dollars: Intl.NumberFormatOptions = {
  currency: 'USD',
  maximumFractionDigits: 0,
  style: 'currency',
}

const schema = z.custom<Draft>().and(
  z
    .object({
      amount: z
        .number({ error: 'Enter an amount.' })
        .int({ error: 'Whole dollars only.' })
        .min(CREDIT_TOP_UP.min, {
          error: `At least ${formatDollars(CREDIT_TOP_UP.min)}.`,
        })
        .max(CREDIT_TOP_UP.max, {
          error: `At most ${formatDollars(CREDIT_TOP_UP.max)}.`,
        }),
      threshold: z
        .number({ error: 'Enter an amount.' })
        .int({ error: 'Whole dollars only.' })
        .min(0, { error: 'At least $0.' }),
    })
    .refine(({ amount, threshold }) => threshold < amount, {
      error: 'Add more than the amount it tops up below.',
      path: ['amount'],
      ...whenValid,
    })
)

const DollarsInput = ({
  autoFocus,
  id,
  min,
  onChange,
  value,
}: {
  autoFocus?: boolean
  id: string
  min: number
  onChange: (value: number | null) => void
  value: number | null
}) => (
  <NumberField
    id={id}
    value={value}
    min={min}
    max={CREDIT_TOP_UP.max}
    step={5}
    format={dollars}
    onValueChange={onChange}
  >
    <NumberFieldGroup>
      <NumberFieldDecrement />
      <NumberFieldInput autoFocus={autoFocus} />
      <NumberFieldIncrement />
    </NumberFieldGroup>
  </NumberField>
)

const AutoTopUpForm = ({
  onDone,
  settings,
}: {
  onDone: () => void
  settings: Settings
}) => {
  const { error, isPending, mutate, variables } = useMutation({
    ...rpc.SetAutoTopUp.mutationOptions(),
    meta: { event: 'ai_credits_auto_top_up_changed' },
    onSuccess: async () => {
      await queryClient.invalidateQueries(rpc.GetCredits.queryOptions())
      onDone()
    },
  })
  const opening: Draft = {
    amount: settings.amount ?? CREDIT_TOP_UP.autoTopUpAmount,
    threshold: settings.threshold ?? CREDIT_TOP_UP.autoTopUpThreshold,
  }
  const form = useAppForm({
    defaultValues: opening,
    onSubmit: ({ value }) =>
      value.amount !== null &&
      value.threshold !== null &&
      mutate({
        amount: value.amount,
        enabled: true,
        threshold: value.threshold,
      }),
    validators: { onChange: schema, onMount: schema },
  })
  const turningOff = isPending && variables.enabled === false

  return (
    <Form form={form}>
      <DialogHeader>
        <DialogTitle>Top up automatically</DialogTitle>
        <DialogDescription>
          Charges the card of your last top-up when credits run low, at once if
          they already are.
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <form.AppField name="threshold">
            {(field) => (
              <field.Field>
                <field.Label>When credits fall below</field.Label>
                <DollarsInput
                  id={field.name}
                  autoFocus
                  min={0}
                  value={field.state.value}
                  onChange={field.handleChange}
                />
              </field.Field>
            )}
          </form.AppField>
          <form.AppField name="amount">
            {(field) => (
              <field.Field>
                <field.Label>Add credits</field.Label>
                <DollarsInput
                  id={field.name}
                  min={CREDIT_TOP_UP.min}
                  value={field.state.value}
                  onChange={field.handleChange}
                />
              </field.Field>
            )}
          </form.AppField>
        </div>
        <form.Subscribe selector={({ values }) => values.amount}>
          {(amount) =>
            amount !== null &&
            amount >= CREDIT_TOP_UP.min && (
              <p className="text-muted-foreground text-sm">
                Each top-up charges{' '}
                {formatDollars(topUpChargeCents(amount) / 100)} (
                {formatDollars(amount)} + {CREDIT_TOP_UP.fee * 100}% fee).
              </p>
            )
          }
        </form.Subscribe>
        {error && (
          <Alert variant="error">
            <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
        )}
      </div>
      <DialogFooter>
        {settings.enabled && (
          <Button
            type="button"
            variant="outline"
            className="sm:mr-auto"
            disabled={isPending}
            onClick={() => mutate({ enabled: false })}
          >
            <LoadingContent loading={turningOff}>Turn off</LoadingContent>
          </Button>
        )}
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <form.Subscribe
          selector={({ values }) =>
            !settings.enabled ||
            values.amount !== opening.amount ||
            values.threshold !== opening.threshold
          }
        >
          {(changed) => (
            <Button type="submit" disabled={isPending || !changed}>
              <LoadingContent loading={isPending && !turningOff}>
                {settings.enabled ? 'Save' : 'Turn on'}
              </LoadingContent>
            </Button>
          )}
        </form.Subscribe>
      </DialogFooter>
    </Form>
  )
}

const describe = (settings: Settings) => {
  if (settings.enabled) {
    return `On: below ${formatDollars(settings.threshold ?? CREDIT_TOP_UP.autoTopUpThreshold)}, adds ${formatDollars(settings.amount ?? CREDIT_TOP_UP.autoTopUpAmount)}.`
  }
  return settings.failedAt
    ? "Turned off: the last payment didn't go through. Check your card under Billing → Manage."
    : 'Off. Charges your last card when credits run low.'
}

export const AutoTopUp = ({ settings }: { settings: Settings }) => {
  const [open, setOpen] = useState(false)

  return (
    <SettingsRow title="Top up automatically" description={describe(settings)}>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger render={<Button size="sm" variant="outline" />}>
          {settings.enabled ? 'Manage' : 'Set up'}
        </DialogTrigger>
        <DialogContent>
          <AutoTopUpForm settings={settings} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </SettingsRow>
  )
}
