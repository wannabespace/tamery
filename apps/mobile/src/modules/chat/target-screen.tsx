import { router } from 'expo-router'

import { Icon } from '~/ui/icon'
import { ListRow } from '~/ui/list-row'
import { ListSection } from '~/ui/list-section'
import { Screen } from '~/ui/screen'
import { space } from '~/ui/theme'

import { useChatTargets } from './use-chat-targets'

export const TargetScreen = () => {
  const { pick, selected, targets } = useChatTargets()

  return (
    <Screen contentContainerStyle={{ padding: space(4) }}>
      <ListSection footer="A chat reads and changes only the database it is started in.">
        {targets.map((target, index) => (
          <ListRow
            accessory={
              target.id === selected?.id ? (
                <Icon name="checkmark" size={18} tone="primary" />
              ) : null
            }
            key={target.id}
            onPress={() => {
              pick(target.id)
              router.back()
            }}
            separated={index < targets.length - 1}
            subtitle={target.engine}
            title={[target.connectionName, target.resourceName]
              .filter(Boolean)
              .join(' · ')}
          />
        ))}
      </ListSection>
    </Screen>
  )
}
