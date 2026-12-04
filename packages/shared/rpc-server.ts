import type { Duration } from 'effect'
import { Effect, Option, Result, Schema, SemVer, Stream } from 'effect'
import { HttpRouter, HttpServerRequest, HttpServerResponse } from 'effect/http'
import { RpcSerialization } from 'effect/rpc'

import { BadRequest } from './errors/http'
import {
  RPC_MIN_VERSION,
  UPDATE_REQUIRED_MESSAGE,
  UPDATE_REQUIRED_STATUS,
  VERSION_HEADER,
} from './rpc'

export const UNEXPECTED_DEFECT = 'An unexpected error occurred'

interface Cause {
  readonly _tag: string
  readonly defect?: unknown
  readonly error?: unknown
}

const failedToEncode = (defect: unknown) =>
  typeof defect === 'string' && defect.startsWith('Failed to encode')

const BAD_REQUEST = Schema.encodeSync(Schema.toCodecJson(BadRequest))(
  new BadRequest()
)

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
      onDefect({ defect, status: failedToEncode(defect) ? 500 : 400, tag })
    }
    return UNEXPECTED_DEFECT
  }
  // WARN(contract): RpcServer refuses a bad payload with a string defect; outermost middleware turns handler defects into UNEXPECTED_DEFECT or a failure.
  const redactReason = (tag: string | null, reason: Cause): Cause => {
    if (reason._tag !== 'Die') {
      return reason
    }
    const { defect } = reason
    const refused =
      typeof defect === 'string' &&
      defect !== UNEXPECTED_DEFECT &&
      !failedToEncode(defect)
    redact(tag, defect)
    return refused
      ? { _tag: 'Fail', error: BAD_REQUEST }
      : { ...reason, defect: UNEXPECTED_DEFECT }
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
              redactReason(tag, reason)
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
      onSome: (request) => new Headers(request.headers),
    })
  )
)

const NEWLINE = new Uint8Array([10])

const bodyStream = ({ body }: HttpServerResponse.HttpServerResponse) =>
  body._tag === 'Stream'
    ? body.stream
    : Stream.make(body._tag === 'Uint8Array' ? body.body : new Uint8Array())

/** WARN(engine): Proxies drop an answer without headers (Cloudflare: 100 s) and Bun a quiet stream, so answers start at once, then send `\n` every `interval`. */
export const heartbeat = (interval: Duration.Input = '15 seconds') =>
  HttpRouter.middleware(
    (
      httpEffect
    ): Effect.Effect<
      HttpServerResponse.HttpServerResponse,
      Effect.Error<typeof httpEffect>,
      HttpRouter.Provided
    > =>
      Effect.map(Effect.context<HttpRouter.Provided>(), (context) =>
        HttpServerResponse.stream(
          Stream.merge(
            Stream.unwrap(
              Effect.map(Effect.provideContext(httpEffect, context), bodyStream)
            ),
            Stream.tick(interval).pipe(Stream.as(NEWLINE)),
            { haltStrategy: 'left' }
          ),
          { contentType: RpcSerialization.ndjson.contentType }
        )
      )
  ).layer

const MIN_VERSION = SemVer.parseUnsafe(RPC_MIN_VERSION)

/** WARN(contract): A release from before Effect RPC sends a 0.x version or none (`x-desktop-version` alone from the desktop), so it keeps legacy oRPC on the same path. */
export const serveRpc = (
  request: Request,
  serve: {
    readonly effect: (request: Request) => Promise<Response>
    readonly legacy: (request: Request) => Promise<Response> | Response
  }
) => {
  const version = SemVer.parse(
    request.headers.get(VERSION_HEADER) ??
      request.headers.get('x-desktop-version') ??
      ''
  )
  if (Result.isFailure(version) || version.success.major === 0) {
    return serve.legacy(request)
  }
  return SemVer.isLessThan(SemVer.release(version.success), MIN_VERSION)
    ? new Response(UPDATE_REQUIRED_MESSAGE, { status: UPDATE_REQUIRED_STATUS })
    : serve.effect(request)
}
