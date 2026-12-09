import { EmptyState } from './empty-state'
import { Screen } from './screen'

export const UpdateRequired = () => (
  <Screen>
    <EmptyState
      description="This version of Tamery is out of date. Update Tamery from the App Store to continue."
      icon="arrow.down.app"
      title="Update Tamery"
    />
  </Screen>
)
