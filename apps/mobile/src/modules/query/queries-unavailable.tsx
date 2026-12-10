import { EmptyState } from '~/ui/empty-state'

export const QueriesUnavailable = () => (
  <EmptyState
    description="This engine does not run SQL. Open it on your computer."
    icon="terminal"
    title="Queries are not available yet"
  />
)
