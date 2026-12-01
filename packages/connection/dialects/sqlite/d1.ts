import { noop } from '@tamery/shared/utils'
import { Option, Schema } from 'effect'

import { D1_HOST } from '../../connection-parts'
import { readConnectionString } from '../../parse-connection-string'
import type { RunStatements, SqliteTransport, SqliteValue } from './run'
import { toOutput } from './run'

const decodeD1Answer = Schema.decodeUnknownOption(
  Schema.Struct({
    errors: Schema.Array(Schema.Struct({ message: Schema.String })),
    result: Schema.optional(
      Schema.NullOr(
        Schema.Array(
          Schema.Struct({
            meta: Schema.Struct({ changes: Schema.Number }),
            results: Schema.Struct({
              columns: Schema.mutable(Schema.Array(Schema.String)),
              rows: Schema.Array(Schema.Array(Schema.Unknown)),
            }),
          })
        )
      )
    ),
    success: Schema.Boolean,
  })
)

const SQLITE_CODE_SUFFIX =
  /: (?<code>SQLITE_\w+)(?: \(extended: (?<extendedCode>\w+)\))?$/u

const BARE_OFFSET = / at offset (?<offset>\d+)$/u

interface D1Statement {
  params: unknown[]
  sql: string
}

const toParam = (value: SqliteValue) => {
  if (typeof value === 'bigint') {
    return String(value)
  }
  return value instanceof Uint8Array ? [...value] : value
}

const toStatements = (texts: string[], values: SqliteValue[]) => {
  const params = values.map(toParam)
  return texts.map((sql): D1Statement => ({ params, sql }))
}

// WARN(sync): `diagnose.ts` beside this file matches this text, with or without the code.
const D1_TRANSPORT_ERROR = 'fetch failed'

const SOCKET_CODE = /^(?:E[A-Z]+|EAI_[A-Z]+|UND_ERR_[A-Z_]+)$/u

// WARN(engine): Node puts the code in the cause (an AggregateError for dual-stack), Bun on the error itself, and the desktop worker forwards only the message.
const socketCode = (error: unknown) => {
  const cause = error instanceof Error ? error.cause : undefined
  return [error, ...(cause instanceof AggregateError ? cause.errors : [cause])]
    .map((reason: unknown) =>
      reason instanceof Error && 'code' in reason ? reason.code : undefined
    )
    .find((code: unknown) => typeof code === 'string' && SOCKET_CODE.test(code))
}

const send = async (
  connectionString: string,
  statements: D1Statement[]
): ReturnType<RunStatements> => {
  const [only, ...rest] = statements
  if (!only) {
    return []
  }
  const { database, password, user } = readConnectionString(connectionString)
  const response = await fetch(
    `https://${D1_HOST}/client/v4/accounts/${encodeURIComponent(user)}/d1/database/${encodeURIComponent(database)}/raw`,
    {
      body: JSON.stringify(rest.length === 0 ? only : { batch: statements }),
      headers: {
        Authorization: `Bearer ${password}`,
        'Content-Type': 'application/json',
      },
      method: 'POST',
    }
  ).catch((error: unknown) => {
    throw new Error(
      [D1_TRANSPORT_ERROR, socketCode(error)].filter(Boolean).join(': '),
      { cause: error }
    )
  })
  const answer = Option.getOrNull(
    decodeD1Answer(await response.json().catch(() => null))
  )
  if (!answer?.success || !answer.result) {
    const errors = answer?.errors ?? []
    const messages = errors.map(({ message }) =>
      message
        .replace(SQLITE_CODE_SUFFIX, '')
        .replace(BARE_OFFSET, ' (at offset $<offset>)')
    )
    // WARN(sync): The code leaves the text here, so it rides as fields for `toDriverError`.
    throw Object.assign(
      new Error(
        messages.join('\n') || `Cloudflare answered ${response.status}`
      ),
      errors[0] && SQLITE_CODE_SUFFIX.exec(errors[0].message)?.groups
    )
  }
  return answer.result.map(({ meta, results }) => ({
    affectedRows: meta.changes,
    columns: results.columns,
    rows: results.rows.map((row) => row.map(toOutput)),
  }))
}

const readOnlyTransaction = (connectionString: string) => ({
  commit: noop,
  release: noop,
  rollback: noop,
  run: (texts: string[], values: SqliteValue[]) =>
    send(connectionString, toStatements(texts, values)),
})

const batchedTransaction = (connectionString: string) => {
  let pending: D1Statement[] = []
  return {
    commit: async () => {
      await send(connectionString, pending)
    },
    release: noop,
    rollback: () => {
      pending = []
    },
    run: (texts: string[], values: SqliteValue[]) => {
      pending = [...pending, ...toStatements(texts, values)]
      return Promise.resolve(
        texts.map(() => ({ affectedRows: null, columns: [], rows: [] }))
      )
    },
  }
}

export const d1Transport = {
  run: (connectionString, texts, values) =>
    send(connectionString, toStatements(texts, values)),

  transaction: (connectionString, readOnly) =>
    Promise.resolve(
      readOnly
        ? readOnlyTransaction(connectionString)
        : batchedTransaction(connectionString)
    ),
} satisfies SqliteTransport
