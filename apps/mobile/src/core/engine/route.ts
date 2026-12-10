import { describeConnectionString } from '@tamery/connection/utils'
import {
  getDialect,
  isPhoneDialect,
} from '@tamery/shared/enums/connection-type'
import type {
  ConnectionType,
  Dialect,
  PhoneDialect,
} from '@tamery/shared/enums/connection-type'
import type { SyncType } from '@tamery/shared/enums/sync-type'
import { Effect } from 'effect'

import { getRefusal } from '../connection/availability'
import { NotOnPhone, REFUSALS } from './errors'

export interface RouteInput {
  connectionString: string
  syncType: SyncType
  type: ConnectionType
}

export type Route =
  | { dialect: Dialect; kind: 'cloud-proxy' }
  | { dialect: PhoneDialect; kind: 'device' }

export const getRoute = Effect.fn(function* getRoute({
  connectionString,
  syncType,
  type,
}: RouteInput) {
  const reason = getRefusal(
    { syncType, type },
    describeConnectionString(connectionString)
  )
  if (reason) {
    return yield* new NotOnPhone({ message: REFUSALS[reason], reason })
  }
  const dialect = getDialect(type)
  return isPhoneDialect(dialect)
    ? ({ dialect, kind: 'device' } satisfies Route)
    : ({ dialect, kind: 'cloud-proxy' } satisfies Route)
})
