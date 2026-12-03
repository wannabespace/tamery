import type { Effect } from 'effect'
import { Duration, Schema, SchemaTransformation, Stream } from 'effect'

import { base64ToBytes, bytesToBase64 } from './base64'
import { noop } from './utils'

const KINDS = [
  'bigint',
  'bytes',
  'date',
  'infinity',
  'map',
  'nan',
  'set',
  'undefined',
  'url',
] as const

type Kind = (typeof KINDS)[number]
type Segment = number | string
type Meta = readonly [Kind, ...Segment[]]

const Serialized = Schema.Struct({
  json: Schema.Json,
  meta: Schema.Array(
    Schema.TupleWithRest(Schema.Tuple([Schema.Literals(KINDS)]), [
      Schema.Union([Schema.String, Schema.Number]),
    ])
  ),
})

const isPlainObject = (value: object) => {
  const proto: unknown = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

const hasToJson = (value: object): value is { toJSON: () => unknown } =>
  'toJSON' in value && typeof value.toJSON === 'function'

const serialize = (
  value: unknown,
  path: Segment[],
  meta: Meta[]
): Schema.Json => {
  const mark = (kind: Kind) => meta.push([kind, ...path])
  switch (typeof value) {
    case 'bigint': {
      mark('bigint')
      return value.toString()
    }
    case 'number': {
      if (Number.isNaN(value)) {
        mark('nan')
        return null
      }
      if (!Number.isFinite(value)) {
        mark('infinity')
        return value > 0 ? 'Infinity' : '-Infinity'
      }
      return value
    }
    case 'boolean':
    case 'string': {
      return value
    }
    case 'undefined': {
      mark('undefined')
      return null
    }
    case 'object': {
      break
    }
    default: {
      return null
    }
  }
  if (value === null) {
    return null
  }
  if (value instanceof Date) {
    mark('date')
    return Number.isNaN(value.getTime()) ? null : value.toISOString()
  }
  if (value instanceof URL) {
    mark('url')
    return value.toString()
  }
  if (value instanceof Uint8Array) {
    mark('bytes')
    return bytesToBase64(value)
  }
  if (value instanceof Set || value instanceof Map) {
    const json = serialize(
      value instanceof Set ? [...value] : [...value.entries()],
      path,
      meta
    )
    mark(value instanceof Set ? 'set' : 'map')
    return json
  }
  return serializeObject(value, path, meta)
}

const serializeObject = (
  value: object,
  path: Segment[],
  meta: Meta[]
): Schema.Json => {
  if (Array.isArray(value)) {
    return value.map((item, index) => serialize(item, [...path, index], meta))
  }
  if (!isPlainObject(value) && hasToJson(value)) {
    return serialize(value.toJSON(), path, meta)
  }
  return Object.fromEntries(
    Object.entries(value)
      .filter(
        ([key, item]) =>
          item !== undefined &&
          !(key === 'toJSON' && typeof item === 'function')
      )
      .map(([key, item]) => [key, serialize(item, [...path, key], meta)])
  )
}

const REVIVERS: Record<Kind, (json: unknown) => unknown> = {
  bigint: (json) => BigInt(String(json)),
  bytes: (json) => base64ToBytes(String(json)),
  date: (json) => new Date(typeof json === 'string' ? json : Number.NaN),
  infinity: (json) =>
    json === '-Infinity' ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
  map: (json) => new Map(json as [unknown, unknown][]),
  nan: () => Number.NaN,
  set: (json) => new Set(json as unknown[]),
  undefined: noop,
  url: (json) => new URL(String(json)),
}

type Container = Record<Segment, unknown>

const deserialize = ({ json, meta }: typeof Serialized.Type) => {
  const root: Container = { json }
  const copies = new Set<unknown>()
  const own = (parent: Container, key: Segment): Container => {
    const child = parent[key]
    if (copies.has(child)) {
      return child as Container
    }
    if (child === null || typeof child !== 'object') {
      throw new TypeError(`Invalid RPC data at "${key}"`)
    }
    const copy = Array.isArray(child) ? [...child] : { ...child }
    copies.add(copy)
    parent[key] = copy
    return copy as Container
  }
  for (const [kind, ...path] of meta) {
    let parent = root
    let key: Segment = 'json'
    for (const segment of path) {
      parent = own(parent, key)
      key = segment
    }
    parent[key] = REVIVERS[kind](parent[key])
  }
  return root.json
}

const wireData = <A>(is: (value: unknown) => value is A) =>
  Schema.declare<A>(is, {
    toCodecJson: () =>
      Schema.link<A>()(
        Serialized,
        SchemaTransformation.transform({
          // WARN(contract): Typed by the caller, never checked: a handler's return value crosses the wire as is.
          decode: (serialized) => deserialize(serialized) as A,
          encode: (value) => {
            const meta: Meta[] = []
            return { json: serialize(value, [], meta), meta }
          },
        })
      ),
  })

/** WARN(contract): Keeps the values plain JSON loses (`Date`, `bigint`, bytes, `NaN`, `Infinity`, `undefined`, `Map`, `Set`, `URL`); typed, never checked. */
export const Output = <A>() => wireData<A>((_value): _value is A => true)

export const OutputValues = wireData<unknown[]>((value): value is unknown[] =>
  Array.isArray(value)
)

export type Handled<F> = F extends (...args: never[]) => infer R
  ? R extends Effect.Effect<infer A, unknown, unknown>
    ? A
    : R extends Stream.Stream<infer A, unknown, unknown>
      ? A
      : never
  : never

/** WARN(contract): Bump with any wire change an older client or server cannot read: servers answer a mismatch with `UPDATE_REQUIRED_STATUS`. */
export const RPC_PROTOCOL = 1
export const RPC_PROTOCOL_HEADER = 'x-tamery-rpc'
export const UPDATE_REQUIRED_STATUS = 426
export const UPDATE_REQUIRED_MESSAGE =
  'This version of Tamery is out of date. Update Tamery to continue.'

export const KEEP_ALIVE = '\u0000keep-alive'

export const KeepAlive = Schema.Literal(KEEP_ALIVE)

// WARN(engine): Bun closes a connection idle for 60s and RPC over HTTP sends no pings, so a quiet stream emits one every 15s.
export const keepAlive = <A, E, R>(stream: Stream.Stream<A, E, R>) =>
  Stream.merge(
    stream,
    Stream.tick(Duration.seconds(15)).pipe(Stream.map(() => KEEP_ALIVE as A)),
    { haltStrategy: 'left' }
  )

/** WARN(cast): Typed as `chunk` alone, like `keepAlive`'s ticks: `makeRpcClient` drops them before any caller reads the stream. */
export const withKeepAlive = <S extends Schema.Top>(chunk: S) =>
  Schema.Union([chunk, Schema.Literal(KEEP_ALIVE)]) as Schema.Codec<
    S['Type'],
    S['Encoded'],
    S['DecodingServices'],
    S['EncodingServices']
  >

export const dropKeepAlive = <A, E, R>(stream: Stream.Stream<A, E, R>) =>
  stream.pipe(Stream.filter((item) => item !== KEEP_ALIVE))
