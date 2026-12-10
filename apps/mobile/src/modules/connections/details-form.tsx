import { useState } from 'react'
import { View } from 'react-native'

import type { Connection } from '~/core/connection/sync'
import { GlassButton } from '~/ui/glass-button'
import { SecretField } from '~/ui/secret-field'
import { Text } from '~/ui/text'
import { space } from '~/ui/theme'

import { useSaveDetails } from './use-save-details'

const COPY = {
  password: {
    action: 'Save password',
    description:
      'The password stays in this iPhone’s keychain and never syncs to Tamery.',
    placeholder: 'Password',
  },
  string: {
    action: 'Save connection string',
    description:
      'The connection string stays in this iPhone’s keychain and never syncs to Tamery.',
    placeholder: 'postgres://user:password@host:5432/database',
  },
}

interface DetailsFormProps {
  connection: Pick<Connection, 'id' | 'updatedAt'>
  mode: 'password' | 'string'
}

export const DetailsForm = ({ connection, mode }: DetailsFormProps) => {
  const [value, setValue] = useState('')
  const { error, isPending, save } = useSaveDetails(connection, mode)
  const copy = COPY[mode]

  return (
    <View style={{ gap: space(3) }}>
      <SecretField
        accessibilityLabel={copy.placeholder}
        editable={!isPending}
        enablesReturnKeyAutomatically
        onChangeText={setValue}
        onSubmitEditing={() => save(value, () => setValue(''))}
        placeholder={copy.placeholder}
        returnKeyType="done"
        value={value}
      />
      {error ? (
        <Text size="sm" tone="destructive">
          {error}
        </Text>
      ) : (
        <Text size="xs" tone="mutedForeground">
          {copy.description}
        </Text>
      )}
      <GlassButton
        disabled={value.trim() === ''}
        label={copy.action}
        loading={isPending}
        onPress={() => save(value, () => setValue(''))}
        prominent
      />
    </View>
  )
}
