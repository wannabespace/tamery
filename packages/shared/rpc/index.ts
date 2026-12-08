import { Schema, SchemaGetter, SchemaTransformation } from 'effect'
import { Rpc } from 'effect/rpc'

import { base64ToBytes, bytesToBase64 } from '../crypto/base64'
import { noop } from '../utils'

const KINDS = [
  'bigint',
  'bytes',
  'date',
  'infinity',
  'map',
  'nan',
  'negativeZero',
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
      if (Object.is(value, -0)) {
        mark('negativeZero')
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
    return Array.from(value, (item, index) =>
      serialize(item, [...path, index], meta)
    )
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
  negativeZero: () => -0,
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

/** WARN(contract): Keeps what JSON loses (Date, bigint, bytes, NaN, Infinity, -0, undefined, Map, Set, URL); an array hole arrives as undefined. Never checked. */
export const Output = <A>() => wireData<A>((_value): _value is A => true)

export const OutputValues = wireData<unknown[]>((value): value is unknown[] =>
  Array.isArray(value)
)

/** WARN(contract): A server sends a client without a 1.x version here to legacy oRPC on the same path, so every Effect RPC client sends its app version. */
export const VERSION_HEADER = 'x-app-version'
/** WARN(contract): Raise with a payload change older 1.x clients cannot send (an unreadable answer already asks for an update); they get `UPDATE_REQUIRED_STATUS`. */
export const RPC_MIN_VERSION = '1.0.0'
export const UPDATE_REQUIRED_STATUS = 426
export const UPDATE_REQUIRED_MESSAGE =
  'This version of Tamery is out of date. Update Tamery to continue.'

export const UNEXPECTED_DEFECT = 'An unexpected error occurred'

/** WARN(contract): `toCodecJson` refuses an `Unknown` or `ObjectKeyword` that nests `undefined`, so this encodes the field as `JSON.stringify` does. */
export const jsonEncoded = <S extends Schema.Top>(schema: S) =>
  Schema.toEncoded(schema).pipe(
    Schema.decodeTo(
      schema,
      new SchemaTransformation.Transformation(
        SchemaGetter.passthrough({ strict: false }),
        SchemaGetter.transform((value) =>
          // oxlint-disable-next-line unicorn/prefer-structured-clone -- the JSON text is the wire, and a structured clone keeps what JSON loses
          JSON.parse(JSON.stringify(value))
        )
      )
    )
  )

/** WARN(security): Every rpc's `defect`: a defect's text can quote SQL or a password, so each leaves as `UNEXPECTED_DEFECT`. */
export const RpcDefect = Schema.String.pipe(
  Schema.decodeTo(
    Schema.Unknown,
    SchemaTransformation.transform<unknown, string>({
      decode: (message) => message,
      encode: () => UNEXPECTED_DEFECT,
    })
  )
)

interface WithRpcDefect extends Rpc.Custom {
  readonly out: Rpc.Custom.Out<this['success'], this['error']>
}

export const makeRpc = Rpc.custom<WithRpcDefect>(({ error, success }) => ({
  defect: RpcDefect,
  error,
  success,
}))
