import { ShareError } from '@tamery/proxy/errors'
import type { ColumnKind } from '@tamery/shared/column-kind'
import { sharePage, shareToken } from '@tamery/shared/share'
import { valueToText } from '@tamery/shared/value-text'
import { notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { Cause, Effect, Exit, Predicate, Schema } from 'effect'
import { z } from 'zod'

import { ProxyClient } from './proxy'
import { runtime } from './runtime'
import { unlockToken } from './share.server'

export const SHARE_LOCKED = 'This table needs a password'

const UNAVAILABLE = 'This table cannot be loaded right now.'

// WARN(contract): Throw, never return, as data outlives invalidation under `staleTime: 'static'`, and a fresh Error keeps proxy messages from the viewer.
const failure = (cause: Cause.Cause<unknown>) => {
  const error = Cause.squash(cause)
  if (Predicate.isTagged(error, 'ShareNotFound')) {
    return notFound()
  }
  return new Error(
    Predicate.isTagged(error, 'ShareLocked') ? SHARE_LOCKED : UNAVAILABLE
  )
}

const isShareError = Schema.is(ShareError)

// WARN(engine): Engines like SQLite return booleans as 1 and 0, which as text never check the box.
const cellText = (value: unknown, kind: ColumnKind | null) => {
  if (value === null || value === undefined) {
    return null
  }
  return valueToText(kind === 'boolean' ? Boolean(value) : value)
}

export const getShare = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string(), page: sharePage }))
  .handler(async ({ data }) => {
    const read = await runtime.runPromiseExit(
      Effect.andThen(ProxyClient, (proxy) =>
        proxy.GetShareRows({ ...data, token: unlockToken.get(data.id) })
      )
    )

    if (Exit.isFailure(read)) {
      throw failure(read.cause)
    }

    const share = read.value
    const { columns, rows } = share

    return {
      ...share,
      rows: rows.map((row) =>
        row.map((value, index) => cellText(value, columns[index]?.kind ?? null))
      ),
    }
  })

export const getShareInfo = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data }) => {
    const read = await runtime.runPromiseExit(
      Effect.andThen(ProxyClient, (proxy) =>
        proxy.GetShareInfo({ id: data.id, token: unlockToken.get(data.id) })
      )
    )

    if (Exit.isFailure(read)) {
      throw failure(read.cause)
    }

    const info = read.value

    return {
      ...info,
      filters: info.filters.map(({ column, ref, values, via }) => ({
        column: via ? `${via.table}.${via.target}` : column,
        operator: ref.label,
        value:
          ref.hasValue === false
            ? null
            : values.map((value) => cellText(value, null)).join(', '),
      })),
    }
  })

const rememberUnlock = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string(), token: shareToken }))
  .handler(({ data }) => {
    unlockToken.set(data.id, data.token)
  })

// WARN(security): Call from the browser, never a server function, as the proxy locks out wrong guesses by the caller's address.
export const unlockShare = async (data: {
  id: string
  password: string
}): Promise<string | null> => {
  const unlocked = await runtime.runPromiseExit(
    Effect.andThen(ProxyClient, (proxy) => proxy.UnlockShare(data))
  )

  if (Exit.isFailure(unlocked)) {
    const error = Cause.squash(unlocked.cause)
    return isShareError(error) ? error.message : UNAVAILABLE
  }

  if (unlocked.value.token) {
    await rememberUnlock({ data: { id: data.id, token: unlocked.value.token } })
  }
  return null
}
