import { ActionSheetIOS, Pressable } from 'react-native'

import { Avatar } from '~/ui/avatar'
import { Glass } from '~/ui/glass'
import { Icon } from '~/ui/icon'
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
    <Pressable
      accessibilityLabel={`Workspace ${active.name}`}
      accessibilityRole="button"
      onPress={pick}
      style={{ alignSelf: 'flex-start' }}
    >
      <Glass
        isInteractive
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          gap: space(1.5),
          paddingHorizontal: space(3.5),
          paddingVertical: space(2),
        }}
      >
        <Avatar name={active.name} size={22} />
        <Text numberOfLines={1} size="sm" weight="semibold">
          {active.name}
        </Text>
        <Icon name="chevron.up.chevron.down" size={12} tone="mutedForeground" />
      </Glass>
    </Pressable>
  )
}
