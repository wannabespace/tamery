import { Context, Schema } from 'effect'

import { ApiConfig } from '~/platform/config'
import { services } from '~/runtime'

const accountOrigin = new URL(Context.get(services, ApiConfig).MAIN_URL).origin
const DESTINATION_PATHS = new Set([
  '/account',
  '/account/billing',
  '/account/credits',
])

const isBillingDestination = (value: string) => {
  const url = URL.parse(value)
  return (
    !!url &&
    url.origin === accountOrigin &&
    !url.username &&
    !url.password &&
    DESTINATION_PATHS.has(url.pathname)
  )
}

export const billingDestination = Schema.String.check(
  Schema.makeFilter(isBillingDestination, {
    expected: 'a Tamery account or billing URL',
  })
)
