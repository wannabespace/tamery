import { shareSaveInput } from '@tamery/shared/share'
import { Effect } from 'effect'

import { orpc, permissionsMiddleware } from '~/orpc'

import { Shares } from '../../shares'

export const save = orpc
  .use(permissionsMiddleware)
  .input(shareSaveInput)
  .effect(function* saveHandler({ context, input }) {
    return yield* Effect.andThen(Shares, (shares) =>
      shares.save(context.user.id, input)
    )
  })
