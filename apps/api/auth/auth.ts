import { AsyncLocalStorage } from 'node:async_hooks'

import { drizzleAdapter } from '@better-auth/drizzle-adapter/relations-v2'
import { getAuthenticatorName, passkey } from '@better-auth/passkey'
import { NodeRedis } from '@effect/platform-node'
import { compactPercent } from '@tamery/ai/models'
import { db as promiseDb } from '@tamery/db'
import { users } from '@tamery/db/schema'
import * as schema from '@tamery/db/schema'
import {
  formatBrowserName,
  formatDeviceLabel,
} from '@tamery/shared/auth/device-label'
import {
  AUTH_COOKIE_PREFIX,
  CLIENT_IP_HEADER,
  SOCIAL_PROVIDER_LABELS,
} from '@tamery/shared/constants'
import { ORIGINS } from '@tamery/shared/net/origins'
import { sanitizeLogData } from '@tamery/shared/telemetry/sanitize-log'
import {
  invitableRole,
  isDefaultWorkspaceMetadata,
} from '@tamery/shared/workspace'
import type { WorkspaceRole } from '@tamery/shared/workspace'
import type { Session } from 'better-auth'
import { betterAuth } from 'better-auth'
import { emailHarmony } from 'better-auth-harmony'
import {
  APIError,
  createAuthEndpoint,
  createAuthMiddleware,
  getSessionFromCtx,
  isAPIError,
  sensitiveSessionMiddleware,
} from 'better-auth/api'
import {
  bearer,
  emailOTP,
  lastLoginMethod,
  organization,
  twoFactor,
} from 'better-auth/plugins'
import { createAccessControl } from 'better-auth/plugins/access'
import {
  defaultStatements,
  ownerAc,
} from 'better-auth/plugins/organization/access'
import { eq } from 'drizzle-orm'
import { Context, Effect, Redacted, Schema } from 'effect'
import normalizeEmail from 'validator/lib/normalizeEmail.js'

import { Subscriptions } from '~/modules/billing'
import { Workspaces } from '~/modules/workspaces'
import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'
import { Emails } from '~/platform/emails'
import { locateIp } from '~/platform/geo-ip'
import { PostHog } from '~/platform/posthog'
import { Resend } from '~/platform/resend'
import { safeEqual } from '~/platform/safe-equal'
import { runtime, services } from '~/runtime'

const { client: redis } = Context.get(services, NodeRedis.NodeRedis)
const emails = Context.get(services, Emails)
const config = Context.get(services, ApiConfig)
const posthog = Context.get(services, PostHog)
const resend = Context.get(services, Resend)
const db = Context.get(services, Db)

const BETTER_AUTH_LOG_LEVELS = {
  debug: 'Debug',
  error: 'Error',
  info: 'Info',
  success: 'Info',
  warn: 'Warn',
} as const

const twoFactorPlugin = twoFactor({ allowPasswordless: true })

const mainUrl = new URL(config.MAIN_URL)

const passkeyOrigins =
  config.NODE_ENV === 'development' && config.WEB_URL
    ? {
        origin: [mainUrl.origin, new URL(config.WEB_URL).origin],
        rpID: 'local.tamery.app',
      }
    : { origin: [mainUrl.origin, ORIGINS.web], rpID: mainUrl.hostname }

const PASSKEY_EXISTS_MESSAGE =
  'This device or password manager already has a passkey for your account.'

const passkeyPlugin = passkey({
  authentication: {
    // WARN(security): A passkey sign-in skips the TOTP challenge, so it must be user-verified.
    afterVerification: ({ verification }) => {
      if (!verification.authenticationInfo.userVerified) {
        throw new APIError('UNAUTHORIZED', {
          message: 'Unlock your passkey with your fingerprint, face or PIN.',
        })
      }
    },
  },
  authenticatorSelection: {
    residentKey: 'required',
    userVerification: 'required',
  },
  ...passkeyOrigins,
  registration: {
    afterVerification: async ({ ctx, user, verification }) => {
      const { aaguid, credentialDeviceType } =
        verification.registrationInfo ?? {}

      // WARN(engine): Some password managers ignore excludeCredentials, and device-bound passkeys stay allowed as backups.
      if (credentialDeviceType === 'multiDevice' && aaguid) {
        const duplicate = await ctx.context.adapter.findOne({
          model: 'passkey',
          where: [
            { field: 'userId', value: user.id },
            { field: 'aaguid', value: aaguid },
            { field: 'deviceType', value: credentialDeviceType },
          ],
        })

        if (duplicate) {
          throw new APIError('BAD_REQUEST', { message: PASSKEY_EXISTS_MESSAGE })
        }
      }

      return {
        name:
          getAuthenticatorName(aaguid) ??
          formatDeviceLabel(ctx.headers?.get('user-agent') ?? ''),
      }
    },
  },
})

const workspaceAccess = createAccessControl(defaultStatements)

const providerLabels: Partial<Record<string, string>> = SOCIAL_PROVIDER_LABELS

const KNOWN_DEVICES_TTL = 60 * 60 * 24 * 180
const DESKTOP_VERSION_TTL = 60 * 60 * 24

const authRequest = new AsyncLocalStorage<{ signUp: boolean }>()

const findUser = (userId: string) =>
  runtime.runPromise(
    db.query.users.findFirst({
      columns: { email: true, twoFactorEnabled: true },
      where: { id: { eq: userId } },
    })
  )

export const sendNewSignInEmail = async ({
  ipAddress,
  userAgent,
  userId,
  signedInWithPasskey = false,
  newUser = false,
}: Pick<Session, 'ipAddress' | 'userAgent' | 'userId'> & {
  signedInWithPasskey?: boolean
  newUser?: boolean
}) => {
  const location = locateIp(ipAddress ?? '')
  const knownDevicesKey = `auth:known-devices:${userId}`
  const isNewDevice = await redis
    .sAdd(knownDevicesKey, `${formatBrowserName(userAgent ?? '')}|${location}`)
    .then((added) => added > 0)
    .catch(() => true)
  await redis
    .expire(knownDevicesKey, KNOWN_DEVICES_TTL)
    .catch((error) =>
      runtime.runSync(Effect.logError('known devices TTL not set', error))
    )

  if (newUser || !isNewDevice) {
    return
  }

  const user = await findUser(userId)

  if (!user) {
    return
  }

  await runtime.runPromise(
    emails.send({
      props: {
        device: formatDeviceLabel(userAgent ?? ''),
        ipAddress: ipAddress ?? '',
        location,
        signedInWithPasskey,
        twoFactorEnabled: user.twoFactorEnabled === true,
      },
      subject: 'New sign-in to your Tamery account',
      template: 'NewSignIn',
      to: user.email,
    })
  )
}

const isOAuthCallback = ({ path }: { path?: string }) =>
  path?.startsWith('/callback/') === true

export const auth = betterAuth({
  account: {
    accountLinking: {
      allowUnlinkingAll: true,
    },
  },
  advanced: {
    cookiePrefix: AUTH_COOKIE_PREFIX,
    crossSubDomainCookies: {
      domain: 'tamery.app',
      enabled: true,
    },
    database: {
      generateId: 'uuid',
    },
    // WARN(engine): Not x-forwarded-for: Better Auth puts a multi-hop chain into one global rate-limit bucket.
    ipAddress: {
      ipAddressHeaders: [CLIENT_IP_HEADER],
    },
  },
  appName: 'Tamery',
  basePath: '/auth',
  baseURL: config.API_URL,
  // WARN(security): Membership changes go through the workspaces procedures, which sync devices and revoke shares.
  disabledPaths: [
    '/organization/accept-invitation',
    '/organization/cancel-invitation',
    '/organization/invite-member',
    '/organization/leave',
    '/organization/reject-invitation',
    '/organization/remove-member',
    '/organization/update',
    '/organization/update-member-role',
  ],
  database: drizzleAdapter(promiseDb, {
    provider: 'pg',
    schema,
    usePlural: true,
  }) as ReturnType<typeof drizzleAdapter>,
  databaseHooks: {
    account: {
      create: {
        after: async (account, context) => {
          if (!context || authRequest.getStore()?.signUp) {
            return
          }

          const user = await findUser(account.userId)

          if (!user) {
            return
          }

          const provider =
            providerLabels[account.providerId] ?? account.providerId
          await runtime.runPromise(
            emails.send({
              props: { provider },
              subject: `${provider} was connected to your Tamery account`,
              template: 'SignInMethodLinked',
              to: user.email,
            })
          )
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          try {
            await runtime.runPromise(
              Effect.andThen(Workspaces, (workspaces) =>
                workspaces.ensureDefault(session.userId)
              )
            )
          } catch (error) {
            runtime.runSync(
              Effect.logError(
                'Failed to ensure default workspace on session create',
                error
              )
            )
          }

          return { data: session }
        },
      },
    },
    user: {
      create: {
        after: async (user) => {
          const request = authRequest.getStore()

          if (request) {
            request.signUp = true
          }

          posthog?.capture({
            distinctId: user.id,
            event: 'signed_up',
            properties: { app: 'api' },
          })

          if (resend) {
            const [firstName = '', ...lastName] = user.name.split(' ')

            await resend.contacts.create({
              email: user.email,
              firstName,
              lastName: lastName.join(' '),
              properties: {
                id: user.id,
              },
            })
          }
        },
      },
      delete: {
        before: async (user) => {
          await runtime.runPromise(
            Effect.andThen(Workspaces, (workspaces) =>
              workspaces.deleteSoleMemberWorkspaces(user.id)
            )
          )
        },
      },
      update: {
        after: async (user, context) => {
          if (context?.path.startsWith('/two-factor/')) {
            const enabled = user.twoFactorEnabled === true
            await runtime.runPromise(
              emails.send({
                props: { enabled },
                subject: `Two-factor authentication turned ${enabled ? 'on' : 'off'}`,
                template: 'TwoFactorChanged',
                to: user.email,
              })
            )
          }

          if (config.NODE_ENV !== 'production' || !resend) {
            return
          }

          const [firstName = '', ...lastName] = user.name.split(' ')

          await resend.contacts.update({
            email: user.email,
            firstName,
            lastName: lastName.join(' '),
            properties: {
              id: user.id,
            },
          })
        },
      },
    },
  },
  hooks: {
    after: createAuthMiddleware(async (ctx) => {
      const desktopVersion = ctx.headers?.get('x-desktop-version')

      if (!ctx.context.session) {
        return
      }

      ctx.request?.headers.set('user-id', ctx.context.session.user.id)

      const { session } = ctx.context.session

      if (desktopVersion) {
        const key = `desktop-version:${session.userId}`
        if (!(await redis.exists(key))) {
          await runtime.runPromise(
            db
              .update(users)
              .set({ desktopVersion })
              .where(eq(users.id, session.userId))
          )
          await redis.set(key, '1', {
            expiration: { type: 'EX', value: DESKTOP_VERSION_TTL },
          })
        }
      }
    }),
  },
  logger: {
    log: (level, message, ...args) => {
      // WARN(sync): infra/alerts.tf skips the better-auth logger: its 4xx are noise and onAPIError emails its 5xx.
      runtime.runSync(
        Effect.logWithLevel(BETTER_AUTH_LOG_LEVELS[level])(
          message,
          ...args
        ).pipe(Effect.annotateLogs('logger', 'better-auth'))
      )
    },
  },
  onAPIError: {
    onError: async (error) => {
      if (isAPIError(error) && error.statusCode < 500) {
        return
      }

      const text = JSON.stringify(sanitizeLogData(error), null, 2)

      const sent = await runtime.runPromise(
        emails.alert({ service: 'Better Auth', subject: 'API error', text })
      )
      if (!sent) {
        runtime.runSync(Effect.logError('Alert from Better Auth', { text }))
      }
    },
  },
  plugins: [
    bearer(),
    {
      ...twoFactorPlugin,
      endpoints: {
        ...twoFactorPlugin.endpoints,
        enableTwoFactorWithPasskey: createAuthEndpoint(
          '/two-factor/enable-with-passkey',
          { method: 'POST', use: [sensitiveSessionMiddleware] },
          async (ctx) => {
            const { user } = ctx.context.session
            const where = [{ field: 'userId', value: user.id }]
            const [passkeyRow, twoFactorRow] = await Promise.all([
              ctx.context.adapter.findOne({ model: 'passkey', where }),
              ctx.context.adapter.findOne({ model: 'twoFactor', where }),
            ])

            // WARN(security): The twoFactor row holds the backup codes, the only way back in if the passkey is lost.
            if (!(passkeyRow && twoFactorRow)) {
              throw new APIError('BAD_REQUEST', {
                message: 'Add a passkey before turning this on.',
              })
            }

            await ctx.context.internalAdapter.updateUser(user.id, {
              twoFactorEnabled: true,
            })

            return { status: true }
          }
        ),
      },
      hooks: {
        after: [
          // WARN(security): twoFactor() only challenges password sign-ins, so without this an email code or OAuth skips TOTP.
          ...twoFactorPlugin.hooks.after.map(({ handler }) => ({
            handler,
            matcher: (context: { path?: string }) =>
              context.path === '/sign-in/email-otp' || isOAuthCallback(context),
          })),
          {
            handler: createAuthMiddleware((ctx) => {
              if (isAPIError(ctx.context.returned)) {
                return Promise.resolve()
              }

              const { pathname, search } = new URL(
                ctx.context.responseHeaders?.get('location') ?? config.MAIN_URL
              )

              return Promise.reject(
                ctx.redirect(
                  `${config.MAIN_URL}/two-factor?redirectPath=${encodeURIComponent(pathname + search)}`
                )
              )
            }),
            matcher: isOAuthCallback,
          },
          {
            handler: createAuthMiddleware(async (ctx) => {
              const user = ctx.context.session?.user

              if (!user || isAPIError(ctx.context.returned)) {
                return
              }

              await runtime.runPromise(
                emails.send({
                  subject: 'Your Tamery backup codes were regenerated',
                  template: 'BackupCodesRegenerated',
                  to: user.email,
                })
              )
            }),
            matcher: (context: { path?: string }) =>
              context.path === '/two-factor/generate-backup-codes',
          },
          // WARN(race): Must run after twoFactor's hook, which clears newSession while a challenge is pending.
          {
            handler: createAuthMiddleware(async (ctx) => {
              const { newSession, session } = ctx.context

              if (!newSession || session) {
                return
              }

              await sendNewSignInEmail({
                ...newSession.session,
                newUser: authRequest.getStore()?.signUp,
                signedInWithPasskey:
                  ctx.path === '/passkey/verify-authentication',
              })
            }),
            matcher: () => true,
          },
          // WARN(engine): Adding an app to active 2FA updates no user row, so databaseHooks never see it.
          {
            handler: createAuthMiddleware(async (ctx) => {
              if (ctx.context.newSession || isAPIError(ctx.context.returned)) {
                return
              }

              const session = await getSessionFromCtx(ctx)

              if (session) {
                await runtime.runPromise(
                  emails.send({
                    subject:
                      'An authenticator app was added to your Tamery account',
                    template: 'AuthenticatorAdded',
                    to: session.user.email,
                  })
                )
              }
            }),
            matcher: (context: { path?: string }) =>
              context.path === '/two-factor/verify-totp',
          },
        ],
      },
    },
    emailOTP({
      sendVerificationOTP: async ({ email, otp }) => {
        await runtime.runPromise(
          emails.send({
            props: { code: otp },
            subject: `${otp} is your Tamery code`,
            template: 'SignInCode',
            to: email,
          })
        )
      },
    }),
    organization({
      allowUserToCreateOrganization: false,
      disableOrganizationDeletion: true,
      organizationHooks: {
        beforeCreateInvitation: async ({ organization: workspace }) => {
          const row = await runtime.runPromise(
            db.query.workspaces.findFirst({
              columns: { metadata: true },
              where: { id: { eq: workspace.id } },
            })
          )

          if (row && isDefaultWorkspaceMetadata(row.metadata)) {
            throw APIError.from('FORBIDDEN', {
              code: 'PERSONAL_WORKSPACE',
              message:
                'Your Personal workspace can’t be shared. Create a workspace to invite people.',
            })
          }
        },
      },
      roles: {
        admin: workspaceAccess.newRole({
          invitation: ['create', 'cancel'],
          member: ['create', 'update', 'delete'],
        }),
        editor: workspaceAccess.newRole({}),
        owner: workspaceAccess.newRole(ownerAc.statements),
        viewer: workspaceAccess.newRole({}),
      } satisfies Record<WorkspaceRole, unknown>,
      schema: {
        invitation: {
          fields: {
            organizationId: 'workspaceId',
          },
        },
        member: {
          fields: {
            organizationId: 'workspaceId',
          },
        },
        organization: {
          modelName: 'workspace',
        },
        session: {
          fields: {
            activeOrganizationId: 'activeWorkspaceId',
          },
        },
      },
      sendInvitationEmail: async ({
        email,
        id,
        inviter,
        organization: workspace,
        role,
      }) => {
        await runtime.runPromise(
          emails.send({
            props: {
              inviterName: inviter.user.name,
              role: invitableRole.parse(role),
              url: `${config.MAIN_URL}/invitation/${id}`,
              workspaceName: workspace.name,
            },
            subject: `${inviter.user.name} invited you to ${workspace.name} on Tamery`,
            template: 'WorkspaceInvitation',
            to: email,
          })
        )
      },
    }),
    {
      ...passkeyPlugin,
      endpoints: {
        ...passkeyPlugin.endpoints,
        twoFactorMethods: createAuthEndpoint(
          '/passkey/two-factor-methods',
          { method: 'GET' },
          async (ctx) => {
            const session = await getSessionFromCtx(ctx)
            // WARN(engine): Reads twoFactor()'s challenge cookie, whose name better-auth does not export.
            const challengeId = session
              ? null
              : await ctx.getSignedCookie(
                  ctx.context.createAuthCookie('two_factor').name,
                  ctx.context.secret
                )
            const challenge = challengeId
              ? await ctx.context.internalAdapter.findVerificationValue(
                  challengeId
                )
              : null
            const userId = session?.user.id ?? challenge?.value

            if (!userId) {
              return { hasAuthenticator: true, hasPasskey: false }
            }

            const where = [{ field: 'userId', value: userId }]
            const [passkeyRow, twoFactorRow] = await Promise.all([
              ctx.context.adapter.findOne({ model: 'passkey', where }),
              ctx.context.adapter.findOne<{ verified: boolean | null }>({
                model: 'twoFactor',
                where,
              }),
            ])

            return {
              hasAuthenticator: twoFactorRow?.verified !== false,
              hasPasskey: !!passkeyRow,
            }
          }
        ),
      },
      hooks: {
        before: [
          {
            handler: createAuthMiddleware(async (ctx) => {
              const session = await getSessionFromCtx(ctx)

              if (!session?.user.twoFactorEnabled) {
                return
              }

              const where = [{ field: 'userId', value: session.user.id }]
              const [passkeyCount, twoFactorRow] = await Promise.all([
                ctx.context.adapter.count({ model: 'passkey', where }),
                ctx.context.adapter.findOne<{ verified: boolean | null }>({
                  model: 'twoFactor',
                  where,
                }),
              ])

              if (twoFactorRow?.verified === false && passkeyCount <= 1) {
                throw new APIError('BAD_REQUEST', {
                  message:
                    'This passkey is your only second factor. Set up an authenticator app or disable two-factor authentication first.',
                })
              }
            }),
            matcher: (context: { path?: string }) =>
              context.path === '/passkey/delete-passkey',
          },
        ],
        after: [
          // WARN(engine): The plugin writes passkeys through the raw adapter, so databaseHooks never see them.
          {
            handler: createAuthMiddleware(async (ctx) => {
              const user = ctx.context.session?.user

              if (!user || isAPIError(ctx.context.returned)) {
                return
              }

              await runtime.runPromise(
                emails.send({
                  subject: 'A passkey was added to your Tamery account',
                  template: 'PasskeyAdded',
                  to: user.email,
                })
              )
            }),
            matcher: (context: { path?: string }) =>
              context.path === '/passkey/verify-registration',
          },
        ],
      },
    },
    lastLoginMethod(),
    emailHarmony({ normalizer: normalizeEmail }),
  ],
  rateLimit: {
    customRules: {
      '/get-session': (request, rule) =>
        safeEqual(
          request.headers.get('x-proxy-token') ?? '',
          Redacted.value(config.PROXY_SHARED_SECRET)
        )
          ? false
          : rule,
    },
  },
  secret: Redacted.value(config.BETTER_AUTH_SECRET),
  socialProviders: {
    github: {
      clientId: config.GITHUB_CLIENT_ID ?? '',
      clientSecret: config.GITHUB_CLIENT_SECRET
        ? Redacted.value(config.GITHUB_CLIENT_SECRET)
        : '',
      enabled: !!config.GITHUB_CLIENT_ID && !!config.GITHUB_CLIENT_SECRET,
    },
    google: {
      clientId: config.GOOGLE_CLIENT_ID ?? '',
      clientSecret: config.GOOGLE_CLIENT_SECRET
        ? Redacted.value(config.GOOGLE_CLIENT_SECRET)
        : '',
      // WARN(security): An ID token signs in without the OAuth callback, where the TOTP challenge hooks in.
      disableIdTokenSignIn: true,
      enabled: !!config.GOOGLE_CLIENT_ID && !!config.GOOGLE_CLIENT_SECRET,
      prompt: 'select_account',
    },
  },
  trustedOrigins: [
    ORIGINS.site,
    ORIGINS.web,
    'file://',
    ...(config.NODE_ENV === 'development'
      ? ['http://localhost:*', 'https://*.local.tamery.app']
      : []),
  ],
  user: {
    additionalFields: {
      chatCompactPercent: {
        required: false,
        type: 'number',
        validator: {
          input: Schema.toStandardSchemaV1(Schema.NullOr(compactPercent)),
        },
      },
      desktopVersion: {
        input: false,
        required: false,
        type: 'string',
      },
      stripeCustomerId: {
        input: false,
        required: false,
        returned: false,
        type: 'string',
      },
    },
    deleteUser: {
      afterDelete: async (user) => {
        await Promise.all([
          runtime.runPromise(
            emails.send({
              subject: 'Your Tamery account was deleted',
              template: 'AccountDeleted',
              to: user.email,
            })
          ),
          resend?.contacts.remove({ email: user.email }),
        ])
      },
      // WARN(engine): Not the database delete hook: Better Auth deletes sessions and accounts before it runs.
      beforeDelete: async (user) => {
        const subscription = await runtime.runPromise(
          Effect.andThen(Subscriptions, (service) => service.get(user.id))
        )

        if (
          subscription?.userId === user.id &&
          !subscription.cancelAtPeriodEnd &&
          !subscription.cancelAt
        ) {
          throw APIError.from('BAD_REQUEST', {
            code: 'ACTIVE_SUBSCRIPTION',
            message:
              'Cancel your subscription in the billing portal before deleting your account.',
          })
        }

        const lastOwned = await runtime.runPromise(
          Effect.andThen(Workspaces, (workspaces) =>
            workspaces.getLastOwnedSharedName(user.id)
          )
        )

        if (lastOwned) {
          throw APIError.from('BAD_REQUEST', {
            code: 'LAST_WORKSPACE_OWNER',
            message: `Make another member an owner of ${lastOwned} before deleting your account.`,
          })
        }
      },
      enabled: true,
    },
  },
})

export const handleAuth = (request: Request) =>
  authRequest.run({ signUp: false }, () => auth.handler(request))
