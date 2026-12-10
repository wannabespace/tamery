import { EmptyState } from '~/ui/empty-state'
import { Screen } from '~/ui/screen'

export const ConnectionNotFound = () => (
  <Screen>
    <EmptyState
      description="It may have been removed from this workspace."
      icon="questionmark.circle"
      title="Connection not found"
    />
  </Screen>
)
