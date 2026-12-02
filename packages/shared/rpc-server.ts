import { Effect, Option } from 'effect'
import { HttpServerRequest } from 'effect/http'
import { RpcSerialization } from 'effect/rpc'

import {
  RPC_PROTOCOL,
  RPC_PROTOCOL_HEADER,
  UPDATE_REQUIRED_MESSAGE,
  UPDATE_REQUIRED_STATUS,
} from './rpc'

export const UNEXPECTED_DEFECT = 'An unexpected error occurred'

interface Cause {
  readonly _tag: string
  readonly defect?: unknown
}

interface Message {
  readonly _tag: string
  readonly defect?: unknown
  readonly exit?: { readonly _tag: string; readonly cause?: readonly Cause[] }
  readonly id?: number | string
  readonly requestId?: number | string
  readonly tag?: string
}

/** WARN(security): A defect's text can quote SQL or a password, so each leaves as `UNEXPECTED_DEFECT`; `onDefect` gets those no middleware logged. */
export const redactedNdjson = (
  onDefect: (defect: {
    readonly defect: unknown
    readonly status: number
    readonly tag: string | null
  }) => void
): RpcSerialization.RpcSerialization['Service'] => {
  const redact = (tag: string | null, defect: unknown) => {
    if (defect !== UNEXPECTED_DEFECT) {
      const failedToEncode =
        typeof defect === 'string' && defect.startsWith('Failed to encode')
      onDefect({ defect, status: failedToEncode ? 500 : 400, tag })
    }
    return UNEXPECTED_DEFECT
  }
  return {
    ...RpcSerialization.ndjson,
    makeUnsafe: (options) => {
      const parser = RpcSerialization.ndjson.makeUnsafe(options)
      const tags = new Map<string, string>()
      const redactMessage = (message: Message): Message => {
        if (message._tag === 'Defect') {
          return { ...message, defect: redact(null, message.defect) }
        }
        if (message._tag !== 'Exit' || !message.exit?.cause) {
          return message
        }
        const tag = tags.get(String(message.requestId)) ?? null
        return {
          ...message,
          exit: {
            ...message.exit,
            cause: message.exit.cause.map((reason) =>
              reason._tag === 'Die'
                ? { ...reason, defect: redact(tag, reason.defect) }
                : reason
            ),
          },
        }
      }
      return {
        decode: (data) => {
          const messages = parser.decode(data) as readonly Message[]
          for (const message of messages) {
            if (message._tag === 'Request' && message.tag) {
              tags.set(String(message.id), message.tag)
            }
          }
          return messages
        },
        encode: (response) =>
          parser.encode(
            Array.isArray(response)
              ? response.map(redactMessage)
              : redactMessage(response as Message)
          ),
      }
    },
  }
}

/** WARN(security): The HTTP request's own headers: an RPC envelope's headers are the client's to set, so they never decide identity, IP or origin. */
export const httpRequestHeaders = Effect.serviceOption(
  HttpServerRequest.HttpServerRequest
).pipe(
  Effect.map(
    Option.match({
      onNone: () => new Headers(),
      onSome: (request) =>
        new Headers(request.headers),
    })
  )
)

export const isCurrentProtocol = (request: Request) =>
  request.headers.get(RPC_PROTOCOL_HEADER) === String(RPC_PROTOCOL)

/** WARN(contract): oRPC's error body, so an app from before Effect RPC shows the message instead of failing silently. */
export const updateRequired = () =>
  Response.json(
    {
      json: {
        code: 'UPGRADE_REQUIRED',
        defined: false,
        message: UPDATE_REQUIRED_MESSAGE,
        status: UPDATE_REQUIRED_STATUS,
      },
    },
    { status: UPDATE_REQUIRED_STATUS }
  )
