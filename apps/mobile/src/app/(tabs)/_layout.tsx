import { NativeTabs } from 'expo-router/native-tabs'

import { useResumeChats } from '~/modules/chat/use-resume-chats'
import { useResolveConnections } from '~/modules/connections/use-resolve-connections'
import { useUnpairRemovedMachines } from '~/modules/machines/use-unpair-removed-machines'
import { fonts, useTheme } from '~/ui/theme'

export default function TabsLayout() {
  const { colors } = useTheme()
  useResolveConnections()
  useResumeChats()
  useUnpairRemovedMachines()

  return (
    <NativeTabs
      labelStyle={{ fontFamily: fonts.medium }}
      tintColor={colors.primary}
    >
      <NativeTabs.Trigger name="(connections)">
        <NativeTabs.Trigger.Icon sf="cylinder.split.1x2" />
        <NativeTabs.Trigger.Label>Connections</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="chat">
        <NativeTabs.Trigger.Icon sf="sparkles" />
        <NativeTabs.Trigger.Label>Chat</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="saved">
        <NativeTabs.Trigger.Icon sf="bookmark" />
        <NativeTabs.Trigger.Label>Saved</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  )
}
