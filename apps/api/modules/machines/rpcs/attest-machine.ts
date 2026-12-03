import { TooManyRequests } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'
import { z } from 'zod'

import { Auth, RateLimit } from '../../../rpc/middleware'

export const Url = Schema.String.check(
  Schema.makeFilter((value: string) => URL.canParse(value), {
    expected: 'a URL',
  })
)

export const Attestation = {
  nonce: Schema.String.check(
    Schema.isPattern(z.regexes.hex),
    Schema.isMinLength(64),
    Schema.isMaxLength(64)
  ),
  origin: Url,
}

export const AttestMachine = Rpc.make('AttestMachine', {
  error: TooManyRequests,
  payload: Attestation,
})
  .middleware(Auth)
  .annotate(RateLimit, {
    by: 'user',
    key: 'machine-attest',
    limit: 30,
    window: '1 minute',
  })
