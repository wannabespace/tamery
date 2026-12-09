import { Dialect } from '@tamery/shared/enums/connection-type'
import { SafeURL } from '@tamery/shared/net/safe-url'
import { Effect } from 'effect'

import { forwarding } from '../../forwarding'
import { driverCall } from '../../queries/driver'
import { perConnection } from '../../queries/per-connection'
import { deleteSshParams } from '../../ssh/params'
import { createClient, getTransportOptions } from './driver'

const openClient = Effect.fn(function* openClient(connectionString: string) {
  const url = new SafeURL(connectionString)
  const tunnel = yield* forwarding.open(Dialect.ClickHouse, connectionString)
  deleteSshParams(url.searchParams)

  return yield* driverCall(Dialect.ClickHouse, () =>
    Promise.resolve(
      createClient({
        clickhouse_settings: { date_time_output_format: 'iso' },
        ...getTransportOptions(url, tunnel),
        url: url.toString(),
      })
    )
  )
})

export const makeClients = perConnection((connectionString) =>
  Effect.acquireRelease(openClient(connectionString), (client) =>
    Effect.orDie(driverCall(Dialect.ClickHouse, () => client.close()))
  )
)
