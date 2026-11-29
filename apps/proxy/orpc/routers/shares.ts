import { PRIVATE_HOST_MESSAGE } from '@tamery/connection/diagnose-network'
import { DriverErrorSchema } from '@tamery/connection/errors/errors'
import { replaceErrorPrefix } from '@tamery/connection/queries'
import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import {
  SHARE_PAGE_SIZE,
  shareAccessErrors,
  shareCheckInput,
  sharePage,
  shareToken,
  shareUnlockErrors,
} from '@tamery/shared/share'
import { toError, uppercaseFirst } from '@tamery/shared/utils'
import { type } from 'arktype'
import { Cause, Effect, Exit, Redacted, Result, Schema } from 'effect'

import { ApiClient } from '~/api-client'
import { orpc, originMiddleware, resolveConnection } from '~/orpc'
import { ShareRows } from '~/share-rows'

const shareAccess = type({
  id: 'string.uuid',
  token: shareToken.or('null'),
})

const isDriverError = Schema.is(DriverErrorSchema)

// WARN: A driver failure reads as `runQuery` callers see it (`handleQueryError` over the driver's own error): `DriverError.message` is redacted.
const getReadMessage = (failure: unknown) => {
  if (!isDriverError(failure)) {
    return toError(failure).message
  }
  const cause = Redacted.value(failure.cause)
  const thrown =
    cause instanceof AggregateError ? (cause.errors[0] ?? cause) : cause
  return uppercaseFirst(replaceErrorPrefix(toError(thrown).message))
}

export const shares = {
  check: orpc
    .use(originMiddleware)
    .input(shareCheckInput)
    .errors({
      PRIVATE_HOST: {
        message:
          'Shared tables are read from Tamery’s servers, which reach only databases on the internet. This connection’s host is local or on a private network.',
      },
      UNREACHABLE: { message: 'Tamery’s servers could not read this table.' },
    })
    .effect(function* checkHandler({ context, errors, input }) {
      const { dialect, resourceId, ...view } = input
      const { connectionString } = yield* resolveConnection(context, {
        resourceId,
      })

      const shareRows = yield* ShareRows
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
        const message = getReadMessage(Cause.squash(read.cause))
        return yield* Effect.fail(
          message === PRIVATE_HOST_MESSAGE
            ? errors.PRIVATE_HOST()
            : errors.UNREACHABLE({
                message: `Tamery’s servers could not read this table: ${message}`,
              })
        )
      }
    }),
  info: orpc
    .input(shareAccess)
    .errors(shareAccessErrors)
    .effect(function* infoHandler({ input }) {
      const api = yield* ApiClient
      const share = yield* api.resolveShare({ ...input, unlock: null })
      return {
        description: share.description,
        filters: share.view.filters,
        name: share.name,
      }
    }),
  rows: orpc
    .input(shareAccess.merge({ page: sharePage }))
    .errors({
      ...shareAccessErrors,
      UNAVAILABLE: {
        message: 'This table cannot be loaded right now. Try again later.',
      },
    })
    .effect(function* rowsHandler({ errors, input: { page, ...access } }) {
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

      if (
        Result.isFailure(read) &&
        read.failure._tag === 'TooManyDatabaseReads'
      ) {
        return yield* read.failure
      }

      const failing = Result.isFailure(read)

      // WARN: Only the first page reports, so no viewer's deeper page can mark the share failing.
      if (page === 1 && failing !== (share.failingSince !== null)) {
        yield* api.reportShare({ failing, id: access.id }).pipe(Effect.ignore)
      }

      if (Result.isFailure(read)) {
        return yield* Effect.fail(
          errors.UNAVAILABLE({ cause: read.failure.cause })
        )
      }

      return {
        ...base,
        fetchedAt: read.success.fetchedAt,
        hasMore:
          remaining > SHARE_PAGE_SIZE && read.success.rows.length > pageLimit,
        rows: read.success.rows.slice(0, pageLimit),
      }
    }),
  unlock: orpc
    .input(
      Schema.Struct({
        id: Schema.String.check(Schema.isUUID()),
        password: Schema.String.check(Schema.isNonEmpty()),
      })
    )
    .errors(shareUnlockErrors)
    .effect(function* unlockHandler({ context, input: { id, password } }) {
      const api = yield* ApiClient
      const { token } = yield* api.resolveShare({
        id,
        token: null,
        unlock: {
          client: context.headers.get(CLIENT_IP_HEADER) ?? 'unknown',
          password,
        },
      })
      return { token }
    }),
}
