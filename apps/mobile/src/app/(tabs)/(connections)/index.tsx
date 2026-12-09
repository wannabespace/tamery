import { EmptyState } from '~/ui/empty-state'
import { Screen } from '~/ui/screen'

export default function Connections() {
  return (
    <Screen>
      <EmptyState
        description="Sign in to sync your workspace's connections, or add one on this phone."
        icon="cylinder.split.1x2"
        title="No connections yet"
      />
    </Screen>
  )
}
