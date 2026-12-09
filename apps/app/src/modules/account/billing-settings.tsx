import { smallItemInsetClassName } from '@tamery/ui/components/item'
import { cn } from '@tamery/ui/utils/cn'

import { useSubscription } from '~/core/user/use-subscription'

import { Invoices } from './invoices'
import { Plan } from './plan'
import { ProCredits } from './pro-credits'

export const BillingSettings = () => {
  const { subscription } = useSubscription()

  return (
    <>
      <Plan />
      {subscription && <ProCredits />}
      <Invoices />
      <p
        className={cn(
          smallItemInsetClassName,
          'text-muted-foreground text-xs text-pretty'
        )}
      >
        Tamery is independent and funded by its users, with no investors. Your
        subscription pays for its development. Thank you.
      </p>
    </>
  )
}
