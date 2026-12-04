import { passkeys, users } from '@tamery/db/schema'
import { eq } from 'drizzle-orm'
import { Context, Effect, Exit, Layer } from 'effect'

import { Db } from '~/platform/db'

const PUBLIC_PRECISION = 1000

const make = Effect.gen(function* makeUsers() {
  const db = yield* Db

  return {
    getPublicCount: yield* db.$count(users).pipe(
      Effect.map(
        (count) => Math.floor(count / PUBLIC_PRECISION) * PUBLIC_PRECISION
      ),
      Effect.cachedWithTTL((exit) => (Exit.isSuccess(exit) ? '1 hour' : 0))
    ),
    // WARN(security): Unauthenticated callers ask this: it must not tell a missing account from a missing passkey, or it reveals who signed up.
    hasPasskey: (email: string) =>
      db
        .select({ id: passkeys.id })
        .from(passkeys)
        .innerJoin(users, eq(passkeys.userId, users.id))
        .where(eq(users.email, email.toLowerCase()))
        .limit(1)
        .pipe(Effect.map(([passkey]) => !!passkey)),
  }
})

export class Users extends Context.Service<
  Users,
  Effect.Success<typeof make>
>()('account/Users') {
  static readonly layer = Layer.effect(this, make)
}
