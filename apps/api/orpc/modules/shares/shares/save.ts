import {
  FreeShareLimitReached,
  ShareNotSynced,
  ShareReadOnly,
  ShareTargetGone,
} from '@tamery/shared/errors/shares'
import { shareSaveInput } from '@tamery/shared/share'
import { Effect } from 'effect'

import { Shares } from '~/modules/shares/shares'
import { orpc, permissionsMiddleware } from '~/orpc'

export const save = orpc
  .use(permissionsMiddleware)
  .input(shareSaveInput)
  .errors({
    [FreeShareLimitReached.code]: FreeShareLimitReached,
    [ShareNotSynced.code]: ShareNotSynced,
    [ShareReadOnly.code]: ShareReadOnly,
    [ShareTargetGone.code]: ShareTargetGone,
  })
  .effect(function* saveHandler({ context, input }) {
    return yield* Effect.andThen(Shares, (shares) =>
      shares.save(context.user.id, input)
    )
  })
