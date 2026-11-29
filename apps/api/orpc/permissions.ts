import type { Permissions } from '@tamery/shared/permissions'
import { Effect, Schema } from 'effect'
import { createPermix } from 'permix/effect'

import type { ORPCErrorTable } from '~/platform/orpc-error'

export const permissions = createPermix<Permissions>({ id: 'permissions' })

export type Permission = typeof permissions.$inferPath

export class Forbidden extends Schema.TaggedError<Forbidden>()('Forbidden', {
  path: Schema.String,
}) {}

export const checkPermission = (
  ...args: Parameters<typeof permissions.check>
) => permissions.check(...args).pipe(Effect.orDie)

export const requirePermission = (path: Permission) =>
  checkPermission(path).pipe(
    Effect.flatMap((allowed) =>
      allowed ? Effect.void : Effect.fail(new Forbidden({ path }))
    )
  )

export const permissionErrors = {
  Forbidden: ({ path }: Forbidden) => ({
    code: 'FORBIDDEN',
    message:
      path === 'ai.chat.use'
        ? 'To use the AI chat, subscribe to a Pro plan or add your own AI provider key in Settings → AI.'
        : 'To use this feature, a subscription is required. Please subscribe to a Pro plan to continue.',
  }),
} satisfies ORPCErrorTable
