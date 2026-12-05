import {
  afterAll,
  beforeAll,
  expect,
  mock,
  setSystemTime,
  test,
} from 'bun:test'

import type { AnyNestedClient } from '@orpc/client'
import { createORPCClient, ORPCError } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import { walkProcedureContractsSync } from '@orpc/server'
import {
  AiAccess,
  CurrentSession,
  MaybeSession,
  Payer,
  RequestInfo,
} from '@tamery/api-contract/context'
import { ApiRpcs } from '@tamery/api-contract/rpcs'
import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { ShareLocked } from '@tamery/shared/errors/shares'
import { APIError } from 'better-auth/api'
import { Context, Duration, Effect, Option, Redacted, Stream } from 'effect'
import { RateLimiter } from 'effect/persistence'
import { RpcSchema } from 'effect/rpc'
import { Hono } from 'hono'

import { SessionActivity } from '~/lib/session-activity'
import { AiProviders, Credits, Subscriptions } from '~/modules/billing'
import { ApiConfig } from '~/platform/config'
import type { AppVariables } from '~/variables'

import { LEGACY_REQUESTS } from './wire-requests'

const USERS = {
  free: { subscription: null, providers: [] },
  paid: {
    subscription: { id: 'sub-paid', plan: 'pro', status: 'active' },
    providers: [{ kind: 'tamery' }],
  },
  spent: {
    subscription: { id: 'sub-spent', plan: 'pro', status: 'active' },
    providers: [{ kind: 'tamery' }],
  },
} as const

type User = keyof typeof USERS

interface Scenario {
  readonly failure?: 'authApi' | 'declared' | 'defect'
  readonly input?: unknown
  readonly limited?: boolean
  readonly proxyToken?: boolean
  readonly user: User | null
}

const VALID = Symbol('valid input')

const SCENARIOS = {
  signedOut: { input: VALID, user: null },
  signedOutEmptyPayload: { input: {}, user: null },
  notAPayload: { input: 'not a payload', user: 'paid' },
  emptyPayload: { input: {}, user: 'paid' },
  paid: { input: VALID, user: 'paid' },
  free: { input: VALID, user: 'free' },
  freeEmptyPayload: { input: {}, user: 'free' },
  spent: { input: VALID, user: 'spent' },
  spentEmptyPayload: { input: {}, user: 'spent' },
  rateLimited: { input: VALID, limited: true, user: 'paid' },
  rateLimitedEmptyPayload: { input: {}, limited: true, user: 'paid' },
  declaredFailure: { failure: 'declared', input: VALID, user: 'paid' },
  defect: { failure: 'defect', input: VALID, user: 'paid' },
  authApiError: { failure: 'authApi', input: VALID, user: 'paid' },
  proxy: { input: VALID, proxyToken: true, user: 'paid' },
} satisfies Record<string, Scenario>

const PROXY_SECRET = 'proxy-secret'

let scenario: Scenario = SCENARIOS.paid
let observed: Record<string, unknown[]> = {}
const observe = (kind: string, value: unknown) => {
  observed[kind] = [...(observed[kind] ?? []), value]
}

const sessionOf = (user: User) => ({
  session: { id: `session-${user}`, userId: `user-${user}` },
  user: { email: `${user}@tamery.test`, id: `user-${user}`, name: user },
})

mock.module('~/lib/auth', () => ({
  auth: {
    api: {
      getSession: ({ headers }: { headers: Headers }) => {
        const user = headers.get('cookie')?.replace('session=', '')
        return Promise.resolve(
          user && user in USERS ? sessionOf(user as User) : null
        )
      },
    },
  },
}))

mock.module('~/runtime', () => ({
  runtime: { runSync: Effect.runSync },
  services: Context.empty(),
}))

const handled = (tag: string, payload: unknown) =>
  Effect.gen(function* fakeHandler() {
    const payer = yield* Effect.serviceOption(Payer)
    const session = yield* Effect.serviceOption(CurrentSession)
    const maybe = yield* Effect.serviceOption(MaybeSession)
    const access = yield* Effect.serviceOption(AiAccess)
    observe('handled', {
      aiProviders: Option.getOrNull(access)?.aiProviders,
      maybeUser: Option.getOrNull(maybe)?.user?.id,
      payer: Option.getOrNull(payer),
      payload,
      tag,
      user: Option.getOrNull(session)?.user.id ?? null,
    })
    if (scenario.failure === 'declared') {
      return yield* new ShareLocked()
    }
    if (scenario.failure === 'defect') {
      return yield* Effect.die(new Error('handler blew up'))
    }
    if (scenario.failure === 'authApi') {
      return yield* Effect.die(
        new APIError('BAD_REQUEST', {
          code: 'USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION',
          message: 'User is already a member of this organization',
        })
      )
    }
    return tag === 'GetChatAttachment' ? 'aGk=' : { at: new Date(0), tag }
  })

const handlers = await Effect.runPromise(
  ApiRpcs.toHandlers(
    Object.fromEntries(
      [...ApiRpcs.requests.values()].map((rpc) => [
        rpc._tag,
        (payload: unknown) =>
          RpcSchema.isStreamSchema(rpc.successSchema)
            ? Stream.unwrap(
                handled(rpc._tag, payload).pipe(
                  Effect.map((first) => Stream.make(first, { last: true }))
                )
              )
            : handled(rpc._tag, payload),
      ])
    ) as never
  )
)

const limiter = RateLimiter.RateLimiter.of({
  consume: (options: Parameters<RateLimiter.RateLimiter['consume']>[0]) => {
    observe('rateLimit', options)
    return scenario.limited
      ? Effect.fail(
          new RateLimiter.RateLimiterError({
            reason: new RateLimiter.RateLimitExceeded({
              key: options.key,
              limit: options.limit,
              remaining: 0,
              retryAfter: Duration.seconds(30),
            }),
          })
        )
      : Effect.succeed({} as never)
  },
} as never)

const services = Context.mergeAll(
  handlers,
  Context.make(SessionActivity, {
    touch: (id: string, ip: string | null) => observe('touch', { id, ip }),
  } as never),
  Context.make(Subscriptions, {
    get: (userId: string) =>
      Effect.succeed(USERS[userId.replace('user-', '') as User].subscription),
  } as never),
  Context.make(AiProviders, {
    enabled: (userId: string) =>
      Effect.succeed(USERS[userId.replace('user-', '') as User].providers),
    payFor: ({ user }: { user: { id: string } }) =>
      Effect.succeed(user.id === 'user-paid' ? { payer: 'tamery' } : null),
  } as never),
  Context.make(Credits, {
    inPaidSlot: (userId: string, run: Effect.Effect<unknown>) => {
      observe('paidSlot', userId)
      return run
    },
  } as never),
  Context.make(RateLimiter.RateLimiter, limiter),
  Context.make(ApiConfig, {
    PROXY_SHARED_SECRET: Redacted.make(PROXY_SECRET),
  } as never)
)

const log = ({ error, ...data }: Record<string, unknown>) =>
  observe(
    'log',
    error instanceof Object
      ? { ...data, error: { ...error, stack: null } }
      : data
  )

mock.module('~/orpc/context', () => ({
  createContext: (c: { req: { raw: Request } }) => {
    const { headers } = c.req.raw
    const info = {
      clientIp: headers.get(CLIENT_IP_HEADER),
      headers,
      isAppOutdated: false,
      isDesktop: false,
      log,
      userAgent: null,
    }
    return {
      ...info,
      addLogData: log,
      'effect/context': Context.add(services, RequestInfo, info),
      request: c.req.raw,
    }
  },
}))

const { handleLegacyRpc } = await import('~/orpc/handler')
const { router } = await import('~/orpc/routers')

const app = new Hono<{ Variables: AppVariables }>().all('/rpc/*', (c) =>
  handleLegacyRpc(c)
)

const client: AnyNestedClient = createORPCClient(
  new RPCLink({
    fetch: async (url, init) => {
      const response = await app.fetch(new Request(url, init))
      observe('status', response.status)
      return response
    },
    headers: () => ({
      [CLIENT_IP_HEADER]: '203.0.113.9',
      ...(scenario.user && { cookie: `session=${scenario.user}` }),
      ...(scenario.proxyToken && { 'x-proxy-token': PROXY_SECRET }),
    }),
    origin: 'http://api.test',
    url: '/rpc',
  })
)

const PATHS: string[] = []
walkProcedureContractsSync(router, (_procedure, path) => {
  PATHS.push(path.join('.'))
})

const plain = async (value: unknown): Promise<unknown> =>
  value instanceof Blob ? { blob: await value.text(), type: value.type } : value

const answer = async (call: () => Promise<unknown>) => {
  const items: unknown[] = []
  try {
    const output = await call()
    if (
      output === null ||
      typeof output !== 'object' ||
      !(Symbol.asyncIterator in output)
    ) {
      return { output: await plain(output) }
    }
    for await (const item of output as AsyncIterable<unknown>) {
      items.push(item)
    }
    return { streamed: items }
  } catch (error) {
    if (!(error instanceof ORPCError)) {
      throw error
    }
    const { code, data, defined, message } = error
    return {
      error: { code, data, defined, message },
      ...(items.length > 0 && { streamed: items }),
    }
  }
}

const call = (path: string, input: unknown) => {
  let node: unknown = client
  for (const key of path.split('.')) {
    node = (node as Record<string, unknown>)[key]
  }
  return (node as (input: unknown) => Promise<unknown>)(input)
}

beforeAll(() => {
  setSystemTime(new Date('2026-12-01T00:00:00.000Z'))
})

afterAll(() => {
  setSystemTime()
})

test('old clients reach the same procedures', () => {
  expect(PATHS).toMatchSnapshot()
})

test.each(PATHS)('%s answers old clients as on main', async (path) => {
  const answers: Record<string, unknown> = {}
  for (const [name, next] of Object.entries(SCENARIOS)) {
    scenario = next
    observed = {}
    const input = next.input === VALID ? LEGACY_REQUESTS[path] : next.input
    // oxlint-disable-next-line eslint/no-await-in-loop -- scenarios share the fakes, so they run one at a time
    answers[name] = { ...(await answer(() => call(path, input))), ...observed }
  }
  expect(answers).toMatchSnapshot()
})
