import { RunFailed } from '~/core/browse/errors'
import { EmptyState } from '~/ui/empty-state'

interface FailureStateProps {
  failure: unknown
  onRetry: () => void
}

export const FailureState = ({ failure, onRetry }: FailureStateProps) => {
  const failed = failure instanceof RunFailed ? failure : null

  return (
    <EmptyState
      action={{ label: 'Try again', onPress: onRetry }}
      description={failed?.hint ?? 'Something went wrong. Try again.'}
      icon={failed?.offline ? 'wifi.slash' : 'exclamationmark.triangle'}
      title={failed?.title ?? "Couldn't load this"}
    />
  )
}
