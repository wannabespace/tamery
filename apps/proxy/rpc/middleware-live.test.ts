import { expect, mock, test } from 'bun:test'

import { ORIGINS } from '@tamery/shared/origins'
import { Cause, Data, Effect, Exit, Logger } from 'effect'
import { Rpc } from 'effect/rpc'

mock.module('~/env', () => ({
  env: { API_URL: 'https://api.test' },
  nodeEnv: 'test',
}))
const { RequestInfo } = await import('./context')
const { RequestLog, WebOrigin } = await import('./middleware')
const { middlewareLayer } = await import('./middleware-live')

const DRIVER_MESSAGE = 'Key (card)=(4111) already exists'

class ConstraintViolation extends Data.TaggedError('ConstraintViolation')<{
  message: string
}> {}

const call = (
  tag: string,
  handler: Effect.Effect<unknown, unknown, typeof RequestInfo.Identifier>,
  headers: Record<string, string> = {}
) => {
  const lines: Record<string, unknown>[] = []
  const options = {
    client: { id: 0 } as never,
    headers: headers as never,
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
  const { line } = await call('query.execute', failing)
  expect(JSON.stringify(line)).not.toContain('4111')
  expect(line).toMatchObject({
    rpc: 'query.execute',
    status: 500,
    tag: 'ConstraintViolation',
    userId: 'owner',
  })
})

test('any other failure keeps its error', async () => {
  const { line } = await call('shares.rows', failing)
  expect(line.error).toMatchObject({ message: DRIVER_MESSAGE })
})

test('proxy auth refuses a session cookie sent from any origin but the web app', async () => {
  const whoami = Effect.succeed('owner')
  const refused = await Promise.all(
    [ORIGINS.share, 'https://docs.tamery.app'].map((origin) =>
      call('shares.check', whoami, { cookie: 'session=1', origin })
    )
  )
  for (const { exit } of refused) {
    expect(Exit.isFailure(exit) && Cause.squash(exit.cause)).toMatchObject({
      _tag: 'Unauthorized',
    })
  }
  const { exit } = await call('shares.check', whoami, {
    cookie: 'session=1',
    origin: ORIGINS.web,
  })
  expect(Exit.isSuccess(exit) && exit.value).toBe('owner')
})
