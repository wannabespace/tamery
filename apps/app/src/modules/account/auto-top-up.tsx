import { Alert02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { GetCredits } from '@tamery/api-contract/billing/get-credits'
import { CREDIT_TOP_UP } from '@tamery/shared/billing/credits'
import {
  Alert,
  AlertDescription,
  AlertFooter,
} from '@tamery/ui/components/alert'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { Switch } from '@tamery/ui/components/switch'
import { useMutation } from '@tanstack/react-query'
import { Predicate } from 'effect'
import type { Rpc } from 'effect/rpc'

import { queryClient } from '~/core/api/query-client'
import { rpc } from '~/core/api/rpc'

import { AddCreditsDialog } from './add-credits-dialog'
import { DollarsField } from './dollars-field'

type Settings = Rpc.Success<typeof GetCredits>['autoTopUp']

const { queryKey: creditsKey } = rpc.GetCredits.queryOptions()
const saveKey = ['auto-top-up']

const toDraft = (settings: Settings) => ({
  amount: settings.amount ?? CREDIT_TOP_UP.autoTopUpAmount,
  enabled: settings.enabled,
  threshold: settings.threshold ?? CREDIT_TOP_UP.autoTopUpThreshold,
})

export const AutoTopUp = ({
  onCheckout,
  settings,
}: {
  onCheckout: () => void
  settings: Settings
}) => {
  const saved = toDraft(settings)
  const { error, mutate } = useMutation({
    meta: { event: 'ai_credits_auto_top_up_changed' },
    mutationFn: (change: Partial<typeof saved>) =>
      rpc.SetAutoTopUp.call(change),
    mutationKey: saveKey,
    // WARN(race): A refetch while a later save waits in the queue would bring back the old value the next save then builds on.
    onSettled: () =>
      queryClient.isMutating({ mutationKey: saveKey }) <= 1 &&
      queryClient.invalidateQueries({ queryKey: creditsKey }),
    scope: { id: 'auto-top-up' },
  })
  // WARN(race): Two commits land in one tick (a field's blur, then the switch), so each reads the draft the previous one wrote, never this render's.
  const save = (change: Partial<typeof saved>) => {
    const latest = queryClient.getQueryData(creditsKey)
    const draft = { ...(latest ? toDraft(latest.autoTopUp) : saved), ...change }
    void queryClient.cancelQueries({ queryKey: creditsKey })
    queryClient.setQueryData(
      creditsKey,
      (data) => data && { ...data, autoTopUp: { ...data.autoTopUp, ...draft } }
    )
    mutate(change)
  }

  return (
    <SettingsGroup title="Auto top-up">
      {settings.failedAt && !settings.enabled && (
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
          <AlertDescription>
            Auto top-up turned off because the last payment didn&apos;t go
            through. Check your card under Billing → Manage, then turn it back
            on.
          </AlertDescription>
        </Alert>
      )}
      <SettingsRow
        htmlFor="auto-top-up"
        title="Top up automatically"
        description="Charges the card you paid with, so the chat never stops mid-answer. Turning it on, or raising the threshold above your balance, charges at once."
      >
        <Switch
          id="auto-top-up"
          size="sm"
          checked={saved.enabled}
          onCheckedChange={(enabled) => save({ enabled })}
        />
      </SettingsRow>
      {error && (
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
          <AlertDescription>{error.message}</AlertDescription>
          {Predicate.isTagged(error, 'AutoTopUpNeedsCard') && (
            <AlertFooter>
              <AddCreditsDialog onCheckout={onCheckout} />
            </AlertFooter>
          )}
        </Alert>
      )}
      <SettingsRow
        htmlFor="auto-top-up-threshold"
        title="When credits fall below"
      >
        <DollarsField
          id="auto-top-up-threshold"
          min={0}
          max={saved.amount - 1}
          value={saved.threshold}
          onCommit={(threshold) => save({ threshold })}
        />
      </SettingsRow>
      <SettingsRow htmlFor="auto-top-up-amount" title="Add">
        <DollarsField
          id="auto-top-up-amount"
          min={Math.max(CREDIT_TOP_UP.min, saved.threshold + 1)}
          value={saved.amount}
          onCommit={(amount) => save({ amount })}
        />
      </SettingsRow>
    </SettingsGroup>
  )
}
