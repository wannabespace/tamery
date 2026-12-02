import { Button } from '@tamery/ui/components/button'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { Progress } from '@tamery/ui/components/progress'
import { Skeleton } from '@tamery/ui/components/skeleton'
import { Spinner } from '@tamery/ui/components/spinner'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useState } from 'react'

import { orpc } from '~/lib/orpc'

import { AddCreditsDialog } from './add-credits-dialog'
import { AutoTopUp } from './auto-top-up'
import { formatDollars } from './format-dollars'

const RECHECK_EVERY = 3000
const RECHECK_FOR = 10 * 60 * 1000

export const ProCredits = () => {
  const [checkout, setCheckout] = useState<{
    at: number
    lastTopUpId: string | null
  } | null>(null)
  const { data, isError, refetch } = useQuery({
    ...orpc.account.credits.get.queryOptions(),
    refetchInterval: () =>
      checkout && Date.now() - checkout.at < RECHECK_FOR
        ? RECHECK_EVERY
        : false,
  })

  if (!data) {
    return (
      <SettingsGroup title="This month">
        {isError ? (
          <SettingsRow title="Credits didn't load">
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          </SettingsRow>
        ) : (
          <SettingsRow
            title={<Skeleton className="h-3.5 w-32" />}
            description={<Skeleton className="h-3 w-56" />}
          />
        )}
      </SettingsGroup>
    )
  }

  const getLastTopUpId = () =>
    data.topUps.find(({ automatic }) => !automatic)?.id ?? null
  const startCheckout = () =>
    setCheckout({ at: Date.now(), lastTopUpId: getLastTopUpId() })

  return (
    <>
      <SettingsGroup
        title="This month"
        action={<AddCreditsDialog onCheckout={startCheckout} />}
      >
        {checkout && getLastTopUpId() === checkout.lastTopUpId && (
          <SettingsRow
            title="Waiting for payment…"
            description="Finish paying in your browser. Credits show here once the payment lands."
          >
            <Spinner className="text-muted-foreground size-4" />
          </SettingsRow>
        )}
        <SettingsRow
          title="Included with Pro"
          description={`${formatDollars(data.included.spent)} of ${formatDollars(data.included.budget)} used since ${format(data.included.since, 'MMMM d')}. Every AI feature spends this first.`}
        >
          <Progress
            className="w-32"
            value={(data.included.spent / data.included.budget) * 100}
          />
        </SettingsRow>
        <SettingsRow
          title="Credits"
          description={
            data.balance < 0
              ? 'Below zero: the included amount or your next top-up pays this back first.'
              : 'Spent once the included amount is used. They never expire.'
          }
        >
          <span className="text-sm font-medium tabular-nums">
            {formatDollars(data.balance)}
          </span>
        </SettingsRow>
      </SettingsGroup>
      <AutoTopUp settings={data.autoTopUp} onCheckout={startCheckout} />
      {data.topUps.length > 0 && (
        <SettingsGroup title="Top-ups">
          {data.topUps.map((topUp) => (
            <SettingsRow
              key={topUp.id}
              title={format(topUp.createdAt, 'MMMM d, yyyy')}
              description={topUp.automatic ? 'Automatic' : 'Added by you'}
            >
              <span className="text-sm tabular-nums">
                {formatDollars(topUp.amount)}
              </span>
            </SettingsRow>
          ))}
        </SettingsGroup>
      )}
    </>
  )
}
