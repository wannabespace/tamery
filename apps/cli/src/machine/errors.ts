import type { AnyORPCError } from '@orpc/client'
import type { ORPCErrorConstructorMap } from '@orpc/server'
import { ORPCError } from '@orpc/server'
import { SSH_TUNNEL_ERROR } from '@tamery/connection/ssh/params'
import {
  machineHostKey,
  machineNeedsSecrets,
  machineUnconfirmed,
} from '@tamery/shared/machine'
import { redactSecrets } from '@tamery/shared/sanitize-log'
import { toError } from '@tamery/shared/utils'
import { Effect, Schema } from 'effect'

import { KeychainRefused, MachineKeyLost, VaultUnreadable } from '../errors'

export const queryErrors = {
  BAD_REQUEST: {},
  NEEDS_SECRETS: {
    data: machineNeedsSecrets,
    message: 'Enter the missing connection details to run it on the machine.',
  },
  NOT_FOUND: { message: 'This connection is not in your account.' },
  UNCONFIRMED: {
    data: machineUnconfirmed,
    message:
      'This connection opens a file or signs in with credentials from this computer, and nobody allowed these settings on the machine yet. Allow them to run it there.',
  },
  UNKNOWN_HOST_KEY: {
    data: machineHostKey,
    message: `${SSH_TUNNEL_ERROR}The machine's computer doesn't know this SSH host's key. Trust it when Tamery asks, or connect to it once with ssh on that computer.`,
  },
}

export type QueryErrors = ORPCErrorConstructorMap<typeof queryErrors>

const VaultFailureSchema = Schema.Union([
  KeychainRefused,
  MachineKeyLost,
  VaultUnreadable,
])

const isVaultFailure = Schema.is(VaultFailureSchema)

export const toInternalError = (error: unknown) =>
  new ORPCError('INTERNAL_SERVER_ERROR', {
    cause: error,
    message: redactSecrets(toError(error).message),
  })

export const answerVaultFailures = <A, R>(
  effect: Effect.Effect<A, typeof VaultFailureSchema.Type | AnyORPCError, R>
) =>
  effect.pipe(
    Effect.mapError((failure) =>
      isVaultFailure(failure) ? toInternalError(failure) : failure
    )
  )
