import { PRIVATE_HOST_MESSAGE } from '@tamery/connection/diagnose-network'
import { DriverErrorSchema } from '@tamery/connection/errors/errors'
import { replaceErrorPrefix } from '@tamery/connection/queries'
import {
  ShareHostPrivate,
  ShareUnavailable,
  ShareUnreachable,
} from '@tamery/shared/errors/shares'
import { SHARE_PAGE_SIZE } from '@tamery/shared/share'
import { toError, uppercaseFirst } from '@tamery/shared/utils'
import { Cause, Effect, Exit, Redacted, Result, Schema } from 'effect'

import { ApiClient } from '~/api-client'
import { RequestInfo } from '~/rpc/context'
import { resolveConnection } from '~/session'
import { ShareRows } from '~/share-rows'

import type {
  SharesAccessPayload,
  SharesCheckPayload,
  SharesRowsPayload,
  SharesUnlockPayload,
} from '../rpcs'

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

export const check = Effect.fn('shares.check')(function* check({
  dialect,
  resourceId,
  ...view
}: typeof SharesCheckPayload.Type) {
  const { connectionString } = yield* resolveConnection({ resourceId })
  const shareRows = yield* ShareRows
  const read = yield* Effect.exit(
    shareRows.read({ connectionString, dialect, limit: 1, offset: 0, view })
  )
  if (Exit.isFailure(read)) {
    const message = getReadMessage(Cause.squash(read.cause))
    return yield* message === PRIVATE_HOST_MESSAGE
      ? new ShareHostPrivate()
      : new ShareUnreachable({
          message: `Tamery’s servers could not read this table: ${message}`,
        })
  }
})

export const info = Effect.fn('shares.info')(function* info(
  input: typeof SharesAccessPayload.Type
) {
  const api = yield* ApiClient
  const share = yield* api.resolveShare({ ...input, unlock: null })
  return {
    description: share.description,
    filters: share.view.filters,
    name: share.name,
  }
})

export const rows = Effect.fn('shares.rows')(function* rows({
  page,
  ...access
}: typeof SharesRowsPayload.Type) {
  const api = yield* ApiClient
  const share = yield* api.resolveShare({ ...access, unlock: null })
  const view = { ...share.view, schema: share.schema, table: share.table }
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
  const shareRows = yield* ShareRows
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
    yield* api.reportShare({ failing, id: access.id }).pipe(Effect.ignore)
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
      remaining > SHARE_PAGE_SIZE && read.success.rows.length > pageLimit,
    rows: read.success.rows.slice(0, pageLimit),
  }
})

export const unlock = Effect.fn('shares.unlock')(function* unlock({
  id,
  password,
}: typeof SharesUnlockPayload.Type) {
  const api = yield* ApiClient
  const { clientIp } = yield* RequestInfo
  const { token } = yield* api.resolveShare({
    id,
    token: null,
    unlock: { client: clientIp ?? 'unknown', password },
  })
  return { token }
})
