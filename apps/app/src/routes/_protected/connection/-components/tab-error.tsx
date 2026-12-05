import {
  isConnectionFailure,
  isProxyFailure,
} from '@tamery/connection/diagnose'
import { isKeychainLocked } from '@tamery/shared/desktop/keychain'
import { toError } from '@tamery/shared/utils'
import type { ErrorComponentProps } from '@tanstack/react-router'

import {
  MachineError,
  MachineNotPairedError,
  UnconfirmedConnectionError,
} from '~/core/runtime/machine/errors'
import { TableError } from '~/core/table/table-error'

export const TabError = ({ error }: ErrorComponentProps) => {
  const failure = toError(error)
  if (
    isKeychainLocked(error) ||
    error instanceof MachineError ||
    error instanceof MachineNotPairedError ||
    error instanceof UnconfirmedConnectionError ||
    (isConnectionFailure(failure.message) && !isProxyFailure(failure.message))
  ) {
    throw error
  }
  return <TableError error={failure} title="Couldn’t open this tab" />
}
