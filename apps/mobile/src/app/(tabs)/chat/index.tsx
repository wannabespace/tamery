import { Composer } from '~/modules/chat/composer'
import { EmptyState } from '~/ui/empty-state'
import { Screen } from '~/ui/screen'
import { space } from '~/ui/theme'

export default function Chat() {
  return (
    <>
      <Screen contentContainerStyle={{ paddingBottom: space(24) }}>
        <EmptyState
          description="Ask about your data in plain language. Tamery writes the query, runs it on this phone and shows the result."
          icon="sparkles"
          title="Ask your database"
        />
      </Screen>
      <Composer />
    </>
  )
}
