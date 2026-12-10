import { ActionSheetIOS, View } from 'react-native'

import { Avatar } from '~/ui/avatar'
import { Icon } from '~/ui/icon'
import { Press } from '~/ui/press'
import { Text } from '~/ui/text'
import { space } from '~/ui/theme'

import { useWorkspaces } from './use-workspaces'

export const WorkspaceChip = () => {
  const { active, select, workspaces } = useWorkspaces()

  if (!active) {
    return null
  }

  const pick = () => {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        cancelButtonIndex: workspaces.length,
        options: [...workspaces.map(({ name }) => name), 'Cancel'],
        title: 'Workspace',
      },
      (index) => {
        const workspace = workspaces[index]
        if (workspace) {
          select(workspace.id)
        }
      }
    )
  }

  return (
    <Press
      accessibilityLabel={`Workspace ${active.name}`}
      accessibilityRole="button"
      hitSlop={space(2)}
      onPress={pick}
      style={{ alignSelf: 'flex-start' }}
    >
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          gap: space(2),
          maxWidth: '100%',
        }}
      >
        <Avatar name={active.name} size={24} />
        <Text
          numberOfLines={1}
          size="sm"
          style={{ flexShrink: 1 }}
          weight="medium"
        >
          {active.name}
        </Text>
        <Icon name="chevron.up.chevron.down" size={11} tone="mutedForeground" />
      </View>
    </Press>
  )
}
