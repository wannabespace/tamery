import { expect, mock, test } from 'bun:test'

import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { ShareHostPrivate } from '@tamery/shared/errors/shares'
import { ORIGINS } from '@tamery/shared/net/origins'
import { Cause, Data, Effect, Exit, Logger } from 'effect'
import { HttpServerRequest } from 'effect/http'
import { Rpc } from 'effect/rpc'

mock.module('~/env', () => ({
  env: { API_URL: 'https://api.test' },
  nodeEnv: 'test',
}))
const { RequestInfo } = await import('./context')
const { RequestLog, WebOrigin } = await import('./middleware')
const { middlewareLayer } = await import('./middleware-live')
const { HostNotFound } = await import('../errors')

const DRIVER_MESSAGE = 'Key (card)=(4111) already exists'

class ConstraintViolation extends Data.TaggedError('ConstraintViolation')<{
  message: string
}> {}

const call = (
  tag: string,
  handler: Effect.Effect<unknown, unknown, typeof RequestInfo.Identifier>,
  headers: Record<string, string> = {},
  envelope: Record<string, string> = {}
) => {
  const lines: Record<string, unknown>[] = []
  const options = {
    client: { id: 0 } as never,
    headers: envelope as never,
    payload: null,
    remoteParentSpan: undefined,
    requestId: 0n as never,
    rpc: Rpc.make(tag),
  }
  return Effect.gen(function* callRpc() {
    const requestLog = yield* RequestLog
    const webOrigin = yield* WebOrigin
    const exit: Exit.Exit<unknown, unknown> = yield* Effect.exit(
      requestLog(webOrigin(handler as never, options) as never, options)
    )
    return { exit, line: lines[0] ?? {} }
  }).pipe(
    Effect.provideService(
      HttpServerRequest.HttpServerRequest,
      HttpServerRequest.fromWeb(
        new Request('https://proxy.test/rpc', { headers })
      )
    ),
    Effect.scoped,
    Effect.provide(middlewareLayer),
    Effect.provide(
      Logger.layer([
        Logger.formatStructured.pipe(
          Logger.map(({ annotations }) => lines.push(annotations))
        ),
      ])
    ),
    Effect.runPromise
  )
}

const failing = Effect.gen(function* failingHandler() {
  const info = yield* RequestInfo
  info.log({ userId: 'owner' })
  return yield* Effect.fail(
    new ConstraintViolation({ message: DRIVER_MESSAGE })
  )
})

test('a failed query logs its status and tag, never the driver message', async () => {
  const { line } = await call('ExecuteQuery', failing)
  expect(JSON.stringify(line)).not.toContain('4111')
  expect(line).toMatchObject({
    rpc: 'ExecuteQuery',
    status: 500,
    tag: 'ConstraintViolation',
    userId: 'owner',
  })
})

test('refusals of hosts the proxy cannot serve log as 4xx, out of the 5xx alerts', async () => {
  const notFound = await call(
    'ExecuteQuery',
    Effect.fail(
      new HostNotFound({ message: 'getaddrinfo ENOTFOUND db.acme.io' })
    )
  )
  expect(notFound.line).toMatchObject({ status: 400, tag: 'HostNotFound' })
  const privateShare = await call(
    'CheckShare',
    Effect.fail(new ShareHostPrivate())
  )
  expect(privateShare.line).toMatchObject({
    error: { type: 'ShareHostPrivate' },
    status: 400,
  })
})

test('any other failure keeps its error', async () => {
  const { line } = await call('GetShareRows', failing)
  expect(line.error).toMatchObject({ message: DRIVER_MESSAGE })
})

test('proxy auth refuses a session cookie sent from any origin but the web app', async () => {
  const whoami = Effect.succeed('owner')
  const refused = await Promise.all(
    [ORIGINS.share, 'https://docs.tamery.app'].map((origin) =>
      call('CheckShare', whoami, { cookie: 'session=1', origin })
    )
  )
  for (const { exit } of refused) {
    expect(Exit.isFailure(exit) && Cause.squash(exit.cause)).toMatchObject({
      _tag: 'Unauthorized',
    })
  }
  const { exit } = await call('CheckShare', whoami, {
    cookie: 'session=1',
    origin: ORIGINS.web,
  })
  expect(Exit.isSuccess(exit) && exit.value).toBe('owner')
})

test('headers in the RPC envelope never stand in for the HTTP request', async () => {
  const ip = Effect.gen(function* clientIp() {
    const info = yield* RequestInfo
    return info.clientIp
  })
  const { exit } = await call(
    'UnlockShare',
    ip,
    { [CLIENT_IP_HEADER]: '203.0.113.1' },
    { [CLIENT_IP_HEADER]: '198.51.100.7', origin: 'https://evil.test' }
  )
  expect(Exit.isSuccess(exit) && exit.value).toBe('203.0.113.1')
})
