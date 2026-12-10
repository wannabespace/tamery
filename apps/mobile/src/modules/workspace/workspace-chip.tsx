import { ActionSheetIOS } from 'react-native'

import { Avatar } from '~/ui/avatar'
import { PickerChip } from '~/ui/picker-chip'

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
    <PickerChip
      accessibilityLabel={`Workspace ${active.name}`}
      label={active.name}
      leading={<Avatar name={active.name} size={24} />}
      onPress={pick}
    />
  )
}
