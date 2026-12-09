import { readConnectionString } from '@tamery/connection/parse-connection-string'
import { FILE_PARAMS } from '@tamery/connection/utils'
import { Effect } from 'effect'

import { PrivateCertificateUnsupported } from './errors'

const CERTIFICATE_PARAMS = new Set([...FILE_PARAMS, 'sslpfx'])

// WARN(security): With a `ca` the socket library pins the leaf and checks no chain or host name, so a private CA or client certificate is refused here.
export const assertSystemTrust = Effect.fn(function* assertSystemTrust(
  connectionString: string
) {
  const { searchParams } = readConnectionString(connectionString)
  const params = [...searchParams.keys()].filter((key) =>
    CERTIFICATE_PARAMS.has(key)
  )
  if (params.length > 0) {
    return yield* new PrivateCertificateUnsupported({ params })
  }
})
