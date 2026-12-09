import { expect, mock, test } from 'bun:test'

import type { AnyNestedClient } from '@orpc/client'
import { createORPCClient, ORPCError } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import { Payer, RequestInfo } from '@tamery/api-contract/context'
import { ApiRpcs } from '@tamery/api-contract/rpcs'
import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import {
  Arbitrary,
  Context,
  Duration,
  Effect,
  Option,
  Redacted,
  Schema,
  Stream,
} from 'effect'
import { RateLimiter } from 'effect/persistence'
import { RpcSchema } from 'effect/rpc'
import { Hono } from 'hono'

import { SessionActivity } from '~/auth/session-activity'
import { AiProviders, Credits, Subscriptions } from '~/modules/billing'
import type { AnyRoute } from '~/orpc-deprecated/router'
import { ApiConfig } from '~/platform/config'
import type { AppVariables } from '~/variables'

const USERS = {
  free: { providers: [], subscription: null },
  paid: {
    providers: [{ kind: 'tamery' }],
    subscription: { id: 'sub-paid', plan: 'pro', status: 'active' },
  },
  spent: {
    providers: [{ kind: 'tamery' }],
    subscription: { id: 'sub-spent', plan: 'pro', status: 'active' },
  },
} as const

type User = keyof typeof USERS

interface Scenario {
  readonly badInput?: boolean
  readonly limited?: boolean
  readonly noProxyToken?: boolean
  readonly user: User | null
}

const SCENARIOS: Record<string, Scenario> = {
  ok: { user: 'paid' },
  signedOut: { user: null },
  noProxyToken: { noProxyToken: true, user: 'paid' },
  badInput: { badInput: true, user: 'paid' },
  rateLimited: { limited: true, user: 'paid' },
  free: { user: 'free' },
  spent: { user: 'spent' },
  signedOutAndAllWrong: {
    badInput: true,
    limited: true,
    noProxyToken: true,
    user: null,
  },
  freeAndAllWrong: { badInput: true, limited: true, user: 'free' },
  spentAndAllWrong: { badInput: true, limited: true, user: 'spent' },
}

const PROXY_SECRET = 'proxy-secret'
const ANSWER = { at: new Date(0), answered: true }

let scenario: Scenario = SCENARIOS.ok as Scenario
let seen: {
  handled: { payer: unknown; payload: unknown; tag: string }[]
  paidSlots: string[]
  rateLimits: string[]
} = { handled: [], paidSlots: [], rateLimits: [] }

mock.module('~/auth/auth', () => ({
  auth: {
    api: {
      getSession: ({ headers }: { headers: Headers }) => {
        const user = headers.get('cookie')?.replace('session=', '') as User
        return Promise.resolve(
          user in USERS
            ? {
                session: { id: `session-${user}`, userId: `user-${user}` },
                user: { email: `${user}@tamery.test`, id: `user-${user}` },
              }
            : null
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
    seen.handled.push({ payer: Option.getOrNull(payer), payload, tag })
    return tag === 'GetChatAttachment' ? 'aGk=' : ANSWER
  })

const handlers = await Effect.runPromise(
  ApiRpcs.toHandlers(
    Object.fromEntries(
      [...ApiRpcs.requests.values()].map((rpc) => [
        rpc._tag,
        (payload: unknown) =>
          RpcSchema.isStreamSchema(rpc.successSchema)
            ? Stream.fromEffect(handled(rpc._tag, payload))
            : handled(rpc._tag, payload),
      ])
    ) as never
  )
)

const userOf = (id: string) => USERS[id.replace('user-', '') as User]

const services = Context.mergeAll(
  handlers,
  Context.make(SessionActivity, { touch: () => {} } as never),
  Context.make(Subscriptions, {
    get: (id: string) => Effect.succeed(userOf(id).subscription),
  } as never),
  Context.make(AiProviders, {
    enabled: (id: string) => Effect.succeed(userOf(id).providers),
    payFor: ({ user }: { user: { id: string } }) =>
      Effect.succeed(user.id === 'user-paid' ? { payer: 'tamery' } : null),
  } as never),
  Context.make(Credits, {
    inPaidSlot: (id: string, run: Effect.Effect<unknown>) => {
      seen.paidSlots.push(id)
      return run
    },
  } as never),
  Context.make(
    RateLimiter.RateLimiter,
    RateLimiter.RateLimiter.of({
      consume: ({ key, limit }: { key: string; limit: number }) => {
        seen.rateLimits.push(key)
        return scenario.limited
          ? Effect.fail(
              new RateLimiter.RateLimiterError({
                reason: new RateLimiter.RateLimitExceeded({
                  key,
                  limit,
                  remaining: 0,
                  retryAfter: Duration.seconds(30),
                }),
              })
            )
          : Effect.succeed({} as never)
      },
    } as never)
  ),
  Context.make(ApiConfig, {
    PROXY_SHARED_SECRET: Redacted.make(PROXY_SECRET),
  } as never)
)

mock.module('~/orpc-deprecated/context', () => ({
  createContext: (c: { req: { raw: Request } }) => {
    const { headers } = c.req.raw
    const info = {
      clientIp: headers.get(CLIENT_IP_HEADER),
      headers,
      isAppOutdated: false,
      isDesktop: false,
      log: () => {},
      userAgent: null,
    }
    return {
      ...info,
      addLogData: () => {},
      'effect/context': Context.add(services, RequestInfo, info),
      request: c.req.raw,
    }
  },
}))

const { handleLegacyRpc } = await import('~/orpc-deprecated/handler')
const {
  aiPermissionsMiddleware,
  authMiddleware,
  logMiddleware,
  optionalAuthMiddleware,
  paidAiMiddleware,
  permissionsMiddleware,
} = await import('~/orpc-deprecated')
const { proxySecretMiddleware } = await import('~/orpc-deprecated/proxy-secret')
const { input, rateLimit } = await import('~/orpc-deprecated/router')

const { routes } = await import('~/orpc-deprecated/routers')

const app = new Hono<{ Variables: AppVariables }>().all('/rpc/*', (c) =>
  handleLegacyRpc(c)
)

const client: AnyNestedClient = createORPCClient(
  new RPCLink({
    fetch: async (url, init) => await app.fetch(new Request(url, init)),
    headers: () => ({
      [CLIENT_IP_HEADER]: '203.0.113.9',
      ...(scenario.user && { cookie: `session=${scenario.user}` }),
      ...(!scenario.noProxyToken && { 'x-proxy-token': PROXY_SECRET }),
    }),
    origin: 'http://api.test',
    url: '/rpc',
  })
)

type Step = AnyRoute['steps'][number]

const flatten = (node: object, path: string[] = []): [string, AnyRoute][] =>
  'tag' in node
    ? [[path.join('.'), node as AnyRoute]]
    : Object.entries(node).flatMap(([key, child]) =>
        flatten(child as object, [...path, key])
      )

const ROUTES = flatten(routes)

const RPCS = Object.fromEntries(ApiRpcs.requests)

// WARN(cast): The route table's types already check that every tag names an rpc of `ApiRpcs`.
const rpcOf = (route: AnyRoute) =>
  RPCS[route.tag] as NonNullable<(typeof RPCS)[string]>

const NONCE = { nonce: 'a'.repeat(64), origin: 'https://tamery.test' }

// WARN(engine): Effect's Arbitrary cannot derive a `File` or a 64-char hex pattern, so these payloads are written out.
const UNDERIVABLE: Record<string, unknown> = {
  'account.machine.attest': NONCE,
  'account.machine.verify': NONCE,
  'ai.transcribe': { audio: new File(['hi'], 'hi.webm') },
  'ai.updateQuery': {
    context: '',
    editor: '',
    images: [new File(['hi'], 'hi.png', { type: 'image/png' })],
    prompt: 'Count users',
    query: 'select 1',
    type: 'postgres',
  },
}

const payloadOf = async (path: string, route: AnyRoute) => {
  if (!route.takesInput) {
    return { received: undefined, sent: undefined }
  }
  // WARN(cast): A payload schema decodes from its own encoding, so the sample is sent as an old client would.
  const schema = (route.input ?? rpcOf(route).payloadSchema) as Schema.Codec<
    unknown,
    unknown
  >
  const encode = Schema.encodeOption(schema)
  const sent =
    path in UNDERIVABLE
      ? UNDERIVABLE[path]
      : await Effect.runPromise(
          Arbitrary.sampleEffect(
            Arbitrary.schema(schema).pipe(
              Arbitrary.filter((typed) => Option.isSome(encode(typed)))
            ),
            { count: 1, seed: path }
          )
        ).then(([typed]) => Option.getOrThrow(encode(typed)))
  return {
    received: route.toPayload
      ? expect.anything()
      : Option.getOrUndefined(Schema.decodeUnknownOption(schema)(sent)),
    sent,
  }
}

const SESSION_STEPS = new Set<Step>([
  authMiddleware,
  permissionsMiddleware,
  aiPermissionsMiddleware,
])

const rejection = (
  step: Step,
  { badInput, limited, noProxyToken, user }: Scenario
) => {
  if (step === input) {
    return badInput && 'BAD_REQUEST'
  }
  if (step === rateLimit) {
    return limited && 'TOO_MANY_REQUESTS'
  }
  if (step === proxySecretMiddleware) {
    return noProxyToken && 'FORBIDDEN'
  }
  if (SESSION_STEPS.has(step)) {
    return user === null && 'UNAUTHORIZED'
  }
  if (step === paidAiMiddleware) {
    return user === 'spent' && 'AI_BUDGET_SPENT'
  }
  if (step === logMiddleware || step === optionalAuthMiddleware) {
    return false
  }
  // WARN(contract): Every other step is a `requirePermissionMiddleware`, which refuses a user without a plan.
  return user === 'free' && 'FORBIDDEN'
}

const call = async (path: string, payload: unknown) => {
  let node: unknown = client
  for (const key of path.split('.')) {
    node = (node as Record<string, unknown>)[key]
  }
  try {
    const output = await (node as (input: unknown) => Promise<unknown>)(payload)
    if (output instanceof Blob) {
      return { output: await output.text() }
    }
    if (
      output &&
      typeof output === 'object' &&
      Symbol.asyncIterator in output
    ) {
      return { output: await Array.fromAsync(output as AsyncIterable<unknown>) }
    }
    return { output }
  } catch (error) {
    if (!(error instanceof ORPCError)) {
      throw error
    }
    return { code: error.code as string }
  }
}

test.each(ROUTES)(
  '%s answers an old client as its route says',
  async (path, route) => {
    const { received, sent } = await payloadOf(path, route)
    const streams = RpcSchema.isStreamSchema(rpcOf(route).successSchema)
    for (const [name, next] of Object.entries(SCENARIOS)) {
      scenario = next
      seen = { handled: [], paidSlots: [], rateLimits: [] }
      // oxlint-disable-next-line eslint/no-await-in-loop -- scenarios share the fakes, so they run one at a time
      const answer = await call(path, next.badInput ? 'not a payload' : sent)
      const refused = route.steps
        .map((step) => rejection(step, next))
        .find(Boolean)
      expect({ scenario: name, code: answer.code }).toEqual({
        scenario: name,
        code: refused || undefined,
      })
      if (refused) {
        expect(seen.handled).toEqual([])
        continue
      }
      const paid = route.steps.includes(paidAiMiddleware)
      expect(seen).toEqual({
        handled: [
          {
            payer: paid ? { payer: 'tamery' } : null,
            payload: received,
            tag: route.tag,
          },
        ],
        paidSlots:
          paid && !route.steps.includes(aiPermissionsMiddleware)
            ? [`user-${next.user}`]
            : [],
        rateLimits: route.steps.some((step) => step === rateLimit)
          ? [expect.any(String)]
          : [],
      })
      const answered = streams ? [ANSWER] : ANSWER
      expect(answer.output).toEqual(route.fromSuccess ? 'hi' : answered)
    }
  }
)
