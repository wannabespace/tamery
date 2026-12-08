import { parse, stringify } from 'devalue'
import { Schema, SchemaGetter, SchemaTransformation } from 'effect'
import { Rpc } from 'effect/rpc'

const wireData = <A>(is: (value: unknown) => value is A) =>
  Schema.declare<A>(is, {
    toCodecJson: () =>
      Schema.link<A>()(
        Schema.String,
        SchemaTransformation.transform({
          // WARN(contract): Typed by the caller, never checked: a handler's return value crosses the wire as is.
          decode: (text) => parse(text) as A,
          encode: (value) => stringify(value),
        })
      ),
  })

/** WARN(contract): Encoded by devalue: a class instance or function inside throws. */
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
