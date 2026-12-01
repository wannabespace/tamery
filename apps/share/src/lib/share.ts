import { safe } from '@orpc/client'
import type { ColumnKind } from '@tamery/shared/column-kind'
import type { shareAccessErrors } from '@tamery/shared/share'
import { sharePage, shareToken } from '@tamery/shared/share'
import { valueToText } from '@tamery/shared/value-text'
import { notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

import { proxy } from './proxy'
import { unlockToken } from './share.server'

export const SHARE_LOCKED = 'This table needs a password'

const UNAVAILABLE = 'This table cannot be loaded right now.'

// WARN(contract): Throw, never return, as data outlives invalidation under `staleTime: 'static'`, and a fresh Error keeps proxy messages from the viewer.
const failure = (
  error: { code: keyof typeof shareAccessErrors | 'UNAVAILABLE' } | null
) => {
  if (error?.code === 'NOT_FOUND') {
    return notFound()
  }
  return new Error(error?.code === 'LOCKED' ? SHARE_LOCKED : UNAVAILABLE)
}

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
    const { data: share, definedError } = await safe(
      proxy.shares.rows({ ...data, token: unlockToken.get(data.id) })
    )

    if (!share) {
      throw failure(definedError)
    }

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
    const { data: info, definedError } = await safe(
      proxy.shares.info({ id: data.id, token: unlockToken.get(data.id) })
    )

    if (!info) {
      throw failure(definedError)
    }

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
  const { data: unlocked, definedError } = await safe(proxy.shares.unlock(data))

  if (!unlocked) {
    return definedError?.message ?? UNAVAILABLE
  }

  if (unlocked.token) {
    await rememberUnlock({ data: { id: data.id, token: unlocked.token } })
  }
  return null
}
