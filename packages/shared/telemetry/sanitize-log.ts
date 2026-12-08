import { deepRedact } from '@hackylabs/deep-redact'
import { Cause, Logger } from 'effect'

import { decodeURIComponentOrRaw } from '../utils'

/** WARN(security): Up to the userinfo's last `@`: a password may hold a raw `@`, a host never does. */
const URL_PASSWORD = /(?<user>\/\/[^\s/:@]*:)\S*?@(?=[^\s/?#@]*(?:[\s/?#]|$))/gu
const SECRET_NAME =
  /password|passphrase|pwd|token|authorization|ssh_key|sslpfx|authmechanismproperties/iu
/** WARN(security): A query value runs to the next `&` or `#`: a `;` or a quote is part of it. */
const QUERY_PARAM = /(?<key>[?&](?<name>[^\s&#=]+)=)[^\s&#]*/gu
const AUTHORIZATION =
  /(?<key>authorization\s*[:=]\s*(?:(?:basic|bearer|digest|negotiate)\s+)?)[^\s;&'"]+/giu
const KEY_VALUE = /(?<key>(?<name>[\w%-]+)\s*=\s*)[^\s;&'"]+/gu
const MAY_HOLD_SECRET = /[:=]/u
// WARN(security): A failed Drizzle query ends with its bound values, session tokens included, possibly over lines up to the first stack frame.
const QUERY_PARAMS = /^(?<key>params: )[\s\S]*?(?=\n {4}at |$(?![\s\S]))/gmu

/** WARN(security): Decode the name first: a driver reads `%73sh_key` as `ssh_key`. */
const redactWhenSecret = (match: string, key: string, name: string) =>
  SECRET_NAME.test(decodeURIComponentOrRaw(name)) ? `${key}[REDACTED]` : match

export const redactSecrets = (text: string) =>
  text
    .replaceAll(QUERY_PARAMS, '$<key>[REDACTED]')
    .replaceAll(URL_PASSWORD, '$<user>[REDACTED]@')
    .replaceAll(QUERY_PARAM, redactWhenSecret)
    // WARN(race): Before `KEY_VALUE`, which would stop at the space in `Basic abc` and leave `abc`.
    .replaceAll(AUTHORIZATION, '$<key>[REDACTED]')
    .replaceAll(KEY_VALUE, redactWhenSecret)

const redactor = deepRedact({
  caseSensitiveKeyMatch: false,
  fuzzyKeyMatch: true,
  keys: [
    /password/iu,
    /passwd/iu,
    /secret/iu,
    /token/iu,
    /api[-_]?key/iu,
    /authorization/iu,
    /cookie/iu,
    /session/iu,
    /credit[-_]?card/iu,
    /card[-_]?number/iu,
    /cvv/iu,
    /cvc/iu,
    /credentials?/iu,
    /connectionString?/iu,
    /invalidData/iu,
    /^params$/iu,
    // WARN(engine): Postgres puts the offending values here: `Key (token)=(…) already exists`, `Failing row contains (…)`.
    /^detail$/iu,
  ],
  // WARN(engine): Without it, a matched key holding an object or array is walked unredacted.
  retainStructure: true,
  serialise: false,
  // WARN(engine): One test runs every pattern: deep-redact applies only the first test that matches a string.
  stringTests: [{ pattern: MAY_HOLD_SECRET, replacer: redactSecrets }],
  transformers: {
    byConstructor: {
      // WARN(security): Unconverted, an Error is logged as-is, and a validation error's `invalidData` holds the raw input.
      Error: [
        (error) => {
          const { cause, message, name, stack } = error as Error
          return { ...(error as Error), cause, message, name, stack }
        },
      ],
    },
  },
})

export const sanitizeLogData = <T>(data: T): T => redactor(data) as T

const sanitizeCause = (cause: Cause.Cause<unknown>) =>
  Cause.annotate(
    Cause.fromReasons(
      cause.reasons.map((reason) => {
        if (Cause.isFailReason(reason)) {
          return Cause.makeFailReason(sanitizeLogData(reason.error))
        }
        if (Cause.isDieReason(reason)) {
          return Cause.makeDieReason(sanitizeLogData(reason.defect))
        }
        return reason
      })
    ),
    Cause.annotations(cause)
  )

/** WARN(security): Every Effect log, cause included, passes `sanitizeLogData` before `formatStructured` renders it: either can hold a connection string or a token. */
export const jsonLogger = (pretty: boolean, traceProject?: string) =>
  Logger.make((options) => {
    const structured = Logger.formatStructured.log({
      ...options,
      cause: sanitizeCause(options.cause),
    })
    const { span } = options.fiber.cache
    return traceProject && span
      ? {
          ...structured,
          annotations: {
            ...structured.annotations,
            'logging.googleapis.com/spanId': span.spanId,
            'logging.googleapis.com/trace': `projects/${traceProject}/traces/${span.traceId.padStart(32, '0')}`,
          },
        }
      : structured
  }).pipe(
    Logger.map(({ annotations, cause, level, message, timestamp }) =>
      JSON.stringify(
        sanitizeLogData({ ...annotations, cause, level, message, timestamp }),
        null,
        pretty ? 2 : undefined
      )
    ),
    Logger.withLeveledConsole
  )

/** WARN(security): The message alone: a driver's `error` event also hands over its client, whose fields hold the password. */
export const logDriverError = (error: Error) => {
  console.error(sanitizeLogData({ error: error.message }))
}
