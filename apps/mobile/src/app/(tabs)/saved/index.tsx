import { EmptyState } from '~/ui/empty-state'
import { Screen } from '~/ui/screen'

export default function Saved() {
  return (
    <Screen>
      <EmptyState
        description="Queries you save on any device show up here, ready to run."
        icon="bookmark"
        title="No saved queries"
      />
    </Screen>
  )
}
