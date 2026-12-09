import { router } from 'expo-router'

import { GlassIconButton } from './glass-icon-button'

export const AccountButton = () => (
  <GlassIconButton
    icon="person.crop.circle"
    label="Settings"
    onPress={() => router.push('/settings')}
  />
)
