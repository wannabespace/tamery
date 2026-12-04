import '@orpc/effect/extensions/effect'
import '@orpc/effect/extensions/schema'
import { middlewareGen } from '@orpc/effect'
import { ORPCError, os } from '@orpc/server'
import {
  CLIENT_IP_HEADER,
  SESSION_NOT_FOUND_MESSAGE,
} from '@tamery/shared/constants'
import { AiBudgetSpent, NoAiProvider } from '@tamery/shared/errors/billing'
import type { Permissions } from '@tamery/shared/permissions'
import { getPermissions } from '@tamery/shared/permissions'
import { isAPIError } from 'better-auth/api'
import { Duration, Context as EffectContext, Effect } from 'effect'
import { Headers } from 'effect/http'
import { RateLimiter } from 'effect/persistence'
import { Rpc, RpcMessage } from 'effect/rpc'
import { createPermix } from 'permix'

import { auth } from '~/lib/auth'
import { SessionActivity } from '~/lib/session-activity'
import { AiProviders, Credits, Subscriptions } from '~/modules/billing'
import type { AiPayer, AiProviderRow, Subscription } from '~/modules/billing'
import type { Context } from '~/orpc/context'
import type { router } from '~/orpc/routers'
import {
  AiAccess,
  CurrentSession,
  MaybeSession,
  RequestInfo,
} from '~/rpc/context'
import { UserRateLimit } from '~/rpc/middleware'
import { permissions } from '~/rpc/permissions'
import { consumeRateLimit } from '~/rpc/rate-limit'

export const orpc = os.$context<Context>()

export const legacyCall = {
  client: new Rpc.ServerClient(0),
  headers: Headers.empty,
  remoteParentSpan: undefined,
  requestId: RpcMessage.RequestId(0),
}

type AuthErrorCode = keyof typeof auth.$ERROR_CODES

// WARN(contract): Not BAD_REQUEST: the API alerts on every 400.
const CONFLICT_CODES: ReadonlySet<string> = new Set([
  'USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION',
  'USER_IS_ALREADY_INVITED_TO_THIS_ORGANIZATION',
] satisfies AuthErrorCode[])

const WORKSPACE_ERROR_MESSAGES: Partial<Record<string, string>> = {
  INVITATION_LIMIT_REACHED: 'This workspace has too many open invitations.',
  INVITATION_NOT_FOUND:
    'This invitation is no longer open. Ask for a new one if you still need access.',
  INVITER_IS_NO_LONGER_A_MEMBER_OF_THE_ORGANIZATION:
    'The person who invited you has left the workspace. Ask for a new invitation.',
  MEMBER_NOT_FOUND: 'They are no longer a member of this workspace.',
  ORGANIZATION_MEMBERSHIP_LIMIT_REACHED: 'This workspace is full.',
  ORGANIZATION_NOT_FOUND: 'Workspace not found',
  USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION:
    'They are already a member of this workspace.',
  USER_IS_ALREADY_INVITED_TO_THIS_ORGANIZATION:
    'They are already invited to this workspace.',
  YOU_ARE_NOT_A_MEMBER_OF_THIS_ORGANIZATION:
    'You are not a member of this workspace.',
  YOU_ARE_NOT_ALLOWED_TO_CANCEL_THIS_INVITATION:
    'Only admins and owners can cancel invitations.',
  YOU_ARE_NOT_ALLOWED_TO_DELETE_THIS_MEMBER:
    'Only admins and owners can remove members, and only owners can remove an owner.',
  YOU_ARE_NOT_ALLOWED_TO_INVITE_USER_WITH_THIS_ROLE:
    'Only owners can invite with this role.',
  YOU_ARE_NOT_ALLOWED_TO_INVITE_USERS_TO_THIS_ORGANIZATION:
    'Only admins and owners can invite people.',
  YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_MEMBER:
    'Only admins and owners can change roles, and only owners can change an owner’s role or make someone an owner.',
  YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION:
    'This invitation was sent to another email. Sign in with that one to answer it.',
  YOU_CANNOT_LEAVE_THE_ORGANIZATION_AS_THE_ONLY_OWNER:
    'Make another member an owner first: a workspace always keeps one.',
  YOU_CANNOT_LEAVE_THE_ORGANIZATION_WITHOUT_AN_OWNER:
    'Make another member an owner first: a workspace always keeps one.',
} satisfies Partial<Record<AuthErrorCode, string>>

const getSession = (headers: Headers) => auth.api.getSession({ headers })

const sessionOrpc = orpc.errors({
  UNAUTHORIZED: { message: SESSION_NOT_FOUND_MESSAGE },
})

// WARN(security): Every other procedure carries user input or secrets: connection strings, SQL, chat text, share passwords.
const LOGGED_PAYLOADS: ReadonlySet<string> = new Set([
  'banner',
  'connectionsResources',
  'releases',
  'usage',
  'userCount',
  'workspaces',
] satisfies (keyof typeof router)[])

export const logMiddleware = orpc.middleware(
  async ({ context, next, path }, input) => {
    // oxlint-disable-next-line node/callback-return -- middleware post-processes next()
    const result = await next()

    if (LOGGED_PAYLOADS.has(path[0] ?? '') && path.at(-1) !== 'sync') {
      context.addLogData({
        input,
        output:
          (Array.isArray(result.output) && result.output.length > 0) ||
          (typeof result.output === 'object' &&
            result.output !== null &&
            Object.keys(result.output).length > 0) ||
          (!Array.isArray(result.output) &&
            typeof result.output !== 'object' &&
            result.output !== null &&
            !!result.output)
            ? result.output
            : undefined,
      })
    }

    return result
  }
)

export const authMiddleware = logMiddleware.use(
  sessionOrpc.middleware(async ({ context, errors, next }) => {
    const session = await getSession(context.headers)

    if (!session) {
      throw errors.UNAUTHORIZED()
    }

    context.addLogData({ userId: session.user.id })
    void EffectContext.get(context['effect/context'], SessionActivity).touch(
      session.session.id,
      context.headers.get(CLIENT_IP_HEADER)
    )

    try {
      return await next({
        context: {
          ...session,
          'effect/context': EffectContext.add(
            context['effect/context'],
            CurrentSession,
            session
          ),
        },
      })
    } catch (error) {
      if (!isAPIError(error)) {
        throw error
      }

      const code = error.body?.code ?? ''

      throw new ORPCError(
        CONFLICT_CODES.has(code) ? 'CONFLICT' : String(error.status),
        { message: WORKSPACE_ERROR_MESSAGES[code] ?? error.message }
      )
    }
  })
)

export const optionalAuthMiddleware = logMiddleware.use(
  orpc.middleware(async ({ context, next }) => {
    const session = await getSession(context.headers).catch(() => null)

    if (session) {
      context.addLogData({ userId: session.user.id })
    }

    const maybe = {
      session: session?.session ?? null,
      user: session?.user ?? null,
    }

    return next({
      context: {
        ...maybe,
        'effect/context': EffectContext.add(
          context['effect/context'],
          MaybeSession,
          maybe
        ),
      },
    })
  })
)

const permissionsWith = ({
  aiProviders: readsAiProviders,
}: {
  aiProviders: boolean
}) =>
  logMiddleware.use(
    sessionOrpc.middleware(
      middlewareGen(function* permissionsHandler({ context, errors, next }) {
        const session = yield* Effect.promise(() => getSession(context.headers))

        if (!session) {
          return yield* Effect.fail(errors.UNAUTHORIZED())
        }

        const [subscription, aiProviders] = yield* Effect.all(
          [
            Effect.andThen(Subscriptions, (service) =>
              service.get(session.user.id)
            ),
            readsAiProviders
              ? Effect.andThen(AiProviders, (service) =>
                  service.enabled(session.user.id)
                )
              : Effect.succeed(null),
          ],
          { concurrency: 'unbounded' }
        )

        context.addLogData({
          userId: session.user.id,
          ...(subscription && {
            subscriptionId: subscription.id,
            subscriptionStatus: subscription.status,
          }),
        })

        const permix = createPermix<Permissions>(
          getPermissions({
            hasAiProvider: !!aiProviders?.some(({ kind }) => kind !== 'tamery'),
            subscription,
          })
        )

        return yield* next({
          context: {
            ...session,
            aiProviders,
            'effect/context': context['effect/context'].pipe(
              EffectContext.add(permissions.Tag, permix),
              EffectContext.add(CurrentSession, session),
              EffectContext.add(AiAccess, { aiProviders, permix, subscription })
            ),
            subscription,
          },
        })
      })
    )
  )

export const permissionsMiddleware = permissionsWith({ aiProviders: false })

export const aiPermissionsMiddleware = permissionsWith({ aiProviders: true })

// WARN(contract): Use after `aiPermissionsMiddleware`: `permissionsMiddleware` reads no AI providers, so Tamery always pays.
export const paidAiMiddleware = os
  .$context<
    {
      aiProviders: AiProviderRow[] | null
      subscription: Subscription
      user: { id: string }
    } & Pick<Context, 'effect/context'>
  >()
  .middleware(
    middlewareGen(function* paidAi({ context, next }) {
      const payer: AiPayer | null = yield* Effect.andThen(
        AiProviders,
        (service) => service.payFor(context)
      )
      if (!payer) {
        const offersCredits =
          !context.aiProviders ||
          (!!context.subscription &&
            context.aiProviders.some(({ kind }) => kind === 'tamery'))
        return yield* offersCredits ? new AiBudgetSpent() : new NoAiProvider()
      }
      // WARN(race): Only a Tamery-only procedure takes its paid slot here; a chat takes one per Tamery attempt (`AiPayer.answer`, `ChatTurn`), so busy Tamery never blocks others.
      return context.aiProviders
        ? yield* next({ context: { payer } })
        : yield* Effect.andThen(Credits, (service) =>
            service.inPaidSlot(context.user.id, next({ context: { payer } }))
          )
    })
  )

export const rateLimitMiddleware = (rpc: {
  readonly annotations: EffectContext.Context<never>
  readonly middlewares: ReadonlySet<unknown>
}) =>
  os
    .$context<
      Pick<Context, 'effect/context'> & {
        readonly user?: { id: string } | null
      }
    >()
    .middleware(
      middlewareGen(function* rateLimit({ context, next }) {
        const services = context['effect/context']
        yield* consumeRateLimit(
          rpc.annotations,
          rpc.middlewares.has(UserRateLimit)
            ? context.user?.id
            : EffectContext.get(services, RequestInfo).clientIp
        ).pipe(
          Effect.provideService(
            RateLimiter.RateLimiter,
            EffectContext.get(services, RateLimiter.RateLimiter)
          )
        )
        return yield* next()
      })
    )

export const keyedRateLimitMiddleware = <C extends object>({
  key,
  prefix,
  ...limit
}: {
  key: (context: C) => string
  limit: number
  prefix: string
  window: Duration.Input
}) =>
  os.$context<C & Pick<Context, 'effect/context'>>().middleware(
    middlewareGen(function* rateLimit({ context, next }) {
      // WARN(engine): Read, not yielded: middlewareGen cannot resolve the services of a generic context.
      const limiter = EffectContext.get(
        context['effect/context'],
        RateLimiter.RateLimiter
      )
      yield* limiter.consume({ ...limit, key: prefix + key(context) }).pipe(
        Effect.catchReason(
          'RateLimiterError',
          'RateLimitExceeded',
          (exceeded) =>
            Effect.fail(
              new ORPCError('TOO_MANY_REQUESTS', {
                data: {
                  limit: exceeded.limit,
                  remaining: 0,
                  reset: Date.now() + Duration.toMillis(exceeded.retryAfter),
                },
              })
            ),
          (reason) => Effect.die(reason)
        )
      )
      return yield* next()
    })
  )
