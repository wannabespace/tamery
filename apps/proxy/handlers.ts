import { PRIVATE_HOST_MESSAGE } from '@tamery/connection/diagnose-network'
import { DriverErrorSchema } from '@tamery/connection/errors/errors'
import { replaceErrorPrefix } from '@tamery/connection/queries'
import { queryHandlers } from '@tamery/query-proxy'
import {
  ShareHostNotFound,
  ShareHostPrivate,
  ShareUnavailable,
  ShareUnreachable,
} from '@tamery/shared/errors/shares'
import { SHARE_PAGE_SIZE } from '@tamery/shared/share'
import { toError, uppercaseFirst } from '@tamery/shared/utils'
import { Cause, Effect, Exit, Redacted, Result, Schema } from 'effect'

import { ApiClient } from './api-client'
import { HostNotFound } from './errors'
import { assertReachable } from './public-host'
import { RequestInfo } from './rpc/context'
import { ProxyRpcs } from './rpcs'
import { authenticate, resolveConnection } from './session'
import { ShareRows } from './share-rows'

const isDriverError = Schema.is(DriverErrorSchema)

// WARN(sync): Mirrors `handleQueryError` over the driver's own error, as `DriverError.message` is redacted.
const getReadMessage = (failure: unknown) => {
  if (!isDriverError(failure)) {
    return toError(failure).message
  }
  const cause = Redacted.value(failure.cause)
  const thrown =
    cause instanceof AggregateError ? (cause.errors[0] ?? cause) : cause
  return uppercaseFirst(replaceErrorPrefix(toError(thrown).message))
}

export const proxyHandlers = ProxyRpcs.toLayer(
  Effect.gen(function* makeProxyHandlers() {
    const api = yield* ApiClient
    const shareRows = yield* ShareRows

    return ProxyRpcs.of({
      ...queryHandlers({
        connection: Effect.fn(function* resolveQueryConnection(input) {
          if ('connectionString' in input) {
            const ownerId = yield* authenticate()
            yield* assertReachable(input.connectionString)
            return {
              connectionString: input.connectionString,
              guardWrite: null,
              ownerId,
              recheck: null,
            }
          }
          const { connectionString, userId } = yield* resolveConnection(
            'connectionId' in input
              ? { connectionId: input.connectionId }
              : { resourceId: input.resourceId }
          )
          yield* assertReachable(connectionString)
          return {
            connectionString,
            guardWrite: null,
            ownerId: userId,
            recheck: null,
          }
        }),
        owner: Effect.map(authenticate(), (id) => ({ id, rechecked: false })),
      }),
      CheckShare: ({ dialect, resourceId, ...view }) =>
        Effect.gen(function* checkShare() {
          const { connectionString } = yield* resolveConnection({ resourceId })
          const read = yield* Effect.exit(
            shareRows.read({
              connectionString,
              dialect,
              limit: 1,
              offset: 0,
              view,
            })
          )
          if (Exit.isFailure(read)) {
            const failure = Cause.squash(read.cause)
            const message = getReadMessage(failure)
            if (message === PRIVATE_HOST_MESSAGE) {
              return yield* new ShareHostPrivate()
            }
            const refusal = {
              message: `Tamery’s servers could not read this table: ${message}`,
            }
            return yield* failure instanceof HostNotFound
              ? new ShareHostNotFound(refusal)
              : new ShareUnreachable(refusal)
          }
        }),
      GetShareInfo: (input) =>
        Effect.map(api.resolveShare({ ...input, unlock: null }), (share) => ({
          description: share.description,
          filters: share.view.filters,
          name: share.name,
        })),
      GetShareRows: ({ page, ...access }) =>
        Effect.gen(function* getShareRows() {
          const share = yield* api.resolveShare({ ...access, unlock: null })
          const view = {
            ...share.view,
            schema: share.schema,
            table: share.table,
          }
          const isShown = (column: string) =>
            view.columns.some((shown) => shown.id === column)
          const base = {
            columns: view.columns,
            orderBy: Object.fromEntries(
              Object.entries(view.orderBy).filter(([column]) => isShown(column))
            ),
            refresh: share.refresh,
          }

          const offset = (page - 1) * SHARE_PAGE_SIZE
          const remaining = share.maxRows - offset
          if (remaining <= 0) {
            return { ...base, fetchedAt: new Date(), hasMore: false, rows: [] }
          }
          const pageLimit = Math.min(SHARE_PAGE_SIZE, remaining)
          const read = yield* Effect.result(
            shareRows.readCached(share, {
              connectionString: share.connectionString,
              dialect: share.dialect,
              limit: pageLimit + 1,
              offset,
              view,
            })
          )

          const failure = Result.isFailure(read) ? read.failure : null
          if (failure?._tag === 'TooManyDatabaseReads') {
            return yield* failure
          }

          const failing = failure !== null

          // WARN(security): Only the first page reports, so no viewer's deeper page can mark the share failing.
          if (page === 1 && failing !== (share.failingSince !== null)) {
            yield* api
              .reportShare({ failing, id: access.id })
              .pipe(Effect.ignore)
          }

          if (Result.isFailure(read)) {
            const requestInfo = yield* RequestInfo
            requestInfo.log({ readError: getReadMessage(failure?.cause) })
            return yield* new ShareUnavailable()
          }

          return {
            ...base,
            fetchedAt: read.success.fetchedAt,
            hasMore:
              remaining > SHARE_PAGE_SIZE &&
              read.success.rows.length > pageLimit,
            rows: read.success.rows.slice(0, pageLimit),
          }
        }),
      UnlockShare: ({ id, password }) =>
        Effect.gen(function* unlockShare() {
          const { clientIp } = yield* RequestInfo
          const { token } = yield* api.resolveShare({
            id,
            token: null,
            unlock: { client: clientIp ?? 'unknown', password },
          })
          return { token }
        }),
    })
  })
)
