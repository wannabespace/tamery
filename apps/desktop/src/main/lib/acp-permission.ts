import type {
  PermissionOption,
  RequestPermissionOutcome,
} from '@agentclientprotocol/sdk'

/** WARN(security): Only the once options: a single Allow or Decline must never become the agent's standing rule. */
export const permissionOutcome = (
  options: PermissionOption[],
  approved: boolean
): RequestPermissionOutcome => {
  const option = options.find(
    ({ kind }) => kind === (approved ? 'allow_once' : 'reject_once')
  )
  return option
    ? { optionId: option.optionId, outcome: 'selected' }
    : { outcome: 'cancelled' }
}
