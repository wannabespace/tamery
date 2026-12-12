import { isConnectionFailure } from '@tamery/connection/diagnose'
import { isKeychainLocked } from '@tamery/shared/desktop/keychain'
import { BadRequest } from '@tamery/shared/errors/http'
import { toError } from '@tamery/shared/utils'
import { useQueryErrorResetBoundary } from '@tanstack/react-query'
import type { ErrorComponentProps } from '@tanstack/react-router'

import {
  MachineError,
  MachineNotPairedError,
  UnconfirmedConnectionError,
} from '~/core/runtime/machine/errors'
import { MachineFailure } from '~/modules/machine/machine-failure'
import { MachineNotPaired } from '~/modules/machine/machine-not-paired'
import { MachineUnconfirmed } from '~/modules/machine/machine-unconfirmed'

import { ConnectionFailure } from './connection-failure'
import { useRetryOnRouteChange } from './use-retry-on-route-change'

export const ConnectionError = (props: ErrorComponentProps) => {
  const queryErrors = useQueryErrorResetBoundary()
  const retry = () => {
    queryErrors.reset()
    props.reset()
  }
  useRetryOnRouteChange(
    retry,
    props.error instanceof MachineNotPairedError ? props.error.route : null
  )
  if (props.error instanceof MachineError) {
    return <MachineFailure error={props.error} retry={retry} />
  }
  if (props.error instanceof MachineNotPairedError) {
    return (
      <MachineNotPaired
        connectionId={props.error.connectionId}
        route={props.error.route}
      />
    )
  }
  if (props.error instanceof UnconfirmedConnectionError) {
    return <MachineUnconfirmed error={props.error} retry={retry} />
  }
  if (
    isKeychainLocked(props.error) ||
    !(
      props.error instanceof BadRequest ||
      isConnectionFailure(toError(props.error).message)
    )
  ) {
    throw props.error
  }
  return <ConnectionFailure {...props} />
}
