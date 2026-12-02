import { afterAll, expect, spyOn, test } from 'bun:test'

import { ORPCError } from '@orpc/client'
import {
  ConfigProvider,
  Context,
  Effect,
  Layer,
  Logger,
  ManagedRuntime,
} from 'effect'

import { jsonLogger } from './sanitize-log'
import { procedureSpan, traceHeaders, tracerLayer } from './tracing'

interface ExportedSpan {
  events: { attributes: unknown[]; name: string }[]
  name: string
  parentSpanId?: string
  status: { code: number; message?: string }
  traceId: string
}

const received: unknown[] = []
const receiver = Bun.serve({
  fetch: async (request) => {
    received.push(await request.json())
    return Response.json({})
  },
  port: 0,
})
afterAll(() => receiver.stop())

const clientTraceId = '4bf92f3577b34da6a3ce929d0e0e4736'
const secret = 'postgres://admin:hunter2@db.internal/app'

const exportedSpans = async (
  run: (
    interceptor: ReturnType<typeof procedureSpan<never, never>>
  ) => Promise<unknown>,
  {
    endpoint = receiver.url.href,
    trustsCaller = () => false,
  }: { endpoint?: string; trustsCaller?: () => boolean } = {}
) => {
  received.length = 0
  const runtime = ManagedRuntime.make(
    tracerLayer('test').pipe(
      Layer.provide(
        ConfigProvider.layer(
          ConfigProvider.fromUnknown({
            OTEL_EXPORTER_OTLP_ENDPOINT: endpoint,
            OTEL_TRACES_EXPORTER: 'otlp',
          })
        )
      )
    )
  )
  const interceptor = procedureSpan(runtime, trustsCaller)
  const services = await runtime.context()
  await run((options) =>
    interceptor({
      ...options,
      context: { ...options.context, 'effect/context': services },
    })
  ).catch(() => null)
  await runtime.dispose()
  return received.flatMap((body) =>
    (
      body as {
        resourceSpans: { scopeSpans: { spans: ExportedSpan[] }[] }[]
      }
    ).resourceSpans.flatMap(({ scopeSpans }) =>
      scopeSpans.flatMap(({ spans }) => spans)
    )
  )
}

const call = (
  next: (options?: {
    context: { 'effect/context': Context.Context<never> }
  }) => Promise<unknown>,
  { headers = {}, signal }: { headers?: HeadersInit; signal?: AbortSignal } = {}
) => ({
  context: {
    'effect/context': Context.empty(),
    headers: new Headers(headers),
  },
  next,
  path: ['shares', 'resolve'],
  signal,
})

const unsampledParent = {
  traceparent: `00-${clientTraceId}-00f067aa0ba902b7-00`,
}

test('a failed procedure exports its code, never its message, stack or cause', async () => {
  const failure = new Error(
    'Failed query: select 1 params: alice@example.com',
    {
      cause: new Error(`connect ${secret}`),
    }
  )
  let rejected: unknown

  const spans = await exportedSpans((interceptor) =>
    interceptor(
      call(() => {
        throw failure
      })
    ).catch((error_) => {
      rejected = error_
    })
  )

  expect(rejected).toBe(failure)
  expect(spans).toHaveLength(1)
  expect(spans[0]?.status).toEqual({
    code: 2,
    message: 'INTERNAL_SERVER_ERROR',
  })
  const exported = JSON.stringify(received)
  expect(exported).not.toContain('alice@example.com')
  expect(exported).not.toContain('hunter2')
  expect(exported).not.toContain('Failed query')
})

test('a client error or an aborted call is not a span error', async () => {
  const controller = new AbortController()
  controller.abort()

  const spans = await exportedSpans(async (interceptor) => {
    await interceptor(
      call(() => {
        throw new ORPCError('NOT_FOUND')
      })
    ).catch(() => null)
    await interceptor(
      call(
        () => {
          throw new Error('aborted')
        },
        {
          signal: controller.signal,
        }
      )
    ).catch(() => null)
  })

  expect(spans.map((span) => span.status.code)).toEqual([0, 0])
  expect(JSON.stringify(spans)).toContain('NOT_FOUND')
})

test('an untrusted traceparent neither parents nor unsamples the span', async () => {
  const spans = await exportedSpans((interceptor) =>
    interceptor(call(() => Promise.resolve(null), { headers: unsampledParent }))
  )

  expect(spans).toHaveLength(1)
  expect(spans[0]?.traceId).not.toBe(clientTraceId)
  expect(spans[0]?.parentSpanId).toBeFalsy()
})

test('a trusted caller’s trace parents the span and the handler’s spans', async () => {
  let sent: Record<string, string> = {}
  const spans = await exportedSpans(
    (interceptor) =>
      interceptor(
        call(
          async (options) => {
            sent = await Effect.runPromiseWith(
              options?.context['effect/context'] ?? Context.empty()
            )(traceHeaders.pipe(Effect.withSpan('handler')))
          },
          {
            headers: {
              traceparent: `00-${clientTraceId}-00f067aa0ba902b7-01`,
            },
          }
        )
      ),
    { trustsCaller: () => true }
  )

  const rpc = spans.find((span) => span.name === 'rpc shares.resolve')
  const handler = spans.find((span) => span.name === 'handler')
  expect(rpc?.traceId).toBe(clientTraceId)
  expect(rpc?.parentSpanId).toBe('00f067aa0ba902b7')
  expect(handler?.traceId).toBe(clientTraceId)
  expect(sent.traceparent).toContain(clientTraceId)
})

test('without an OTLP endpoint nothing is exported', async () => {
  const spans = await exportedSpans(
    (interceptor) => interceptor(call(() => Promise.resolve(null))),
    { endpoint: '' }
  )

  expect(spans).toHaveLength(0)
})

test('a failed export logs no OTLP header, whatever its name', async () => {
  const refusing = Bun.serve({
    fetch: () => new Response(null, { status: 401 }),
    port: 0,
  })
  const warn = spyOn(console, 'warn').mockImplementation(() => null)
  const runtime = ManagedRuntime.make(
    tracerLayer('test').pipe(
      Layer.provideMerge(Logger.layer([jsonLogger(false)])),
      Layer.provide(
        ConfigProvider.layer(
          ConfigProvider.fromUnknown({
            OTEL_EXPORTER_OTLP_ENDPOINT: refusing.url.href,
            OTEL_EXPORTER_OTLP_HEADERS: 'x-honeycomb-team=vendor-key',
            OTEL_TRACES_EXPORTER: 'otlp',
          })
        )
      )
    )
  )

  await runtime.runPromise(Effect.withSpan(Effect.void, 'export'))
  await runtime.dispose()
  refusing.stop()
  const logged = JSON.stringify(warn.mock.calls)
  warn.mockRestore()

  expect(logged).toContain('Disabling exporter')
  expect(logged).not.toContain('vendor-key')
})
