import type { Duration } from 'effect'
import { Effect, Option, Result, SemVer, Stream } from 'effect'
import { HttpRouter, HttpServerRequest, HttpServerResponse } from 'effect/http'
import { RpcSerialization } from 'effect/rpc'

import {
  RPC_MIN_VERSION,
  UPDATE_REQUIRED_MESSAGE,
  UPDATE_REQUIRED_STATUS,
  VERSION_HEADER,
} from './index'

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
  // WARN(deprecated): Only 0.x clients reach legacy oRPC; remove this branch and `legacy` after 2027-01.
  if (Result.isFailure(version) || version.success.major === 0) {
    return serve.legacy(request)
  }
  return SemVer.isLessThan(SemVer.release(version.success), MIN_VERSION)
    ? new Response(UPDATE_REQUIRED_MESSAGE, { status: UPDATE_REQUIRED_STATUS })
    : serve.effect(request)
}
