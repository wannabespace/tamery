import type { Effect } from 'effect'
import { Duration, Schema, SchemaTransformation, Stream } from 'effect'

const DATE_KEY = '$date'

const dehydrate = (value: unknown): unknown => {
  if (value instanceof Date) {
    return { [DATE_KEY]: value.toISOString() }
  }
  if (Array.isArray(value)) {
    return value.map(dehydrate)
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, dehydrate(item)])
    )
  }
  return value
}

const revive = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(revive)
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value)
    const [first] = entries
    if (entries.length === 1 && first?.[0] === DATE_KEY) {
      return new Date(first[1] as string)
    }
    return Object.fromEntries(entries.map(([key, item]) => [key, revive(item)]))
  }
  return value
}

/** WARN(contract): Typed by the handler, never checked: a handler's return value crosses the wire as is, with `Date`s kept. */
export const Output = <A>() =>
  Schema.declare<A>((_value): _value is A => true, {
    toCodecJson: () =>
      Schema.link<A>()(
        Schema.Json,
        SchemaTransformation.transform({
          decode: (encoded) => revive(encoded) as A,
          encode: (value) => dehydrate(value) as Schema.Json,
        })
      ),
  })

export type Handled<F> = F extends (...args: never[]) => infer R
  ? R extends Effect.Effect<infer A, unknown, unknown>
    ? A
    : R extends Stream.Stream<infer A, unknown, unknown>
      ? A
      : never
  : never

export const KEEP_ALIVE = '\u0000keep-alive'

// WARN(engine): Bun closes a connection idle for 60s and RPC over HTTP sends no pings, so a quiet stream emits one every 15s.
export const keepAlive = <A, E, R>(stream: Stream.Stream<A, E, R>) =>
  Stream.merge(
    stream,
    Stream.tick(Duration.seconds(15)).pipe(Stream.map(() => KEEP_ALIVE as A)),
    { haltStrategy: 'left' }
  )

export const dropKeepAlive = <A, E, R>(stream: Stream.Stream<A, E, R>) =>
  stream.pipe(Stream.filter((item) => item !== KEEP_ALIVE))
