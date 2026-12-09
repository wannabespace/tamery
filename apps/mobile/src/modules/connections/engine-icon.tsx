import { ConnectionType } from '@tamery/shared/enums/connection-type'
import type { SymbolViewProps } from 'expo-symbols'
import { View } from 'react-native'

import { Icon } from '~/ui/icon'
import { radius, useTheme } from '~/ui/theme'

const SYMBOLS: Record<ConnectionType, SymbolViewProps['name']> = {
  [ConnectionType.ClickHouse]: 'chart.bar.xaxis',
  [ConnectionType.DuckDB]: 'bird',
  [ConnectionType.MariaDB]: 'cylinder',
  [ConnectionType.MongoDB]: 'leaf',
  [ConnectionType.MSSQL]: 'server.rack',
  [ConnectionType.MySQL]: 'cylinder',
  [ConnectionType.Oracle]: 'cube',
  [ConnectionType.Postgres]: 'cylinder.split.1x2',
  [ConnectionType.SQLite]: 'internaldrive',
}

export const EngineIcon = ({ type }: { type: ConnectionType }) => {
  const { colors } = useTheme()

  return (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: colors.accent,
        borderRadius: radius.xl,
        height: 40,
        justifyContent: 'center',
        width: 40,
      }}
    >
      <Icon name={SYMBOLS[type]} size={20} tone="primary" />
    </View>
  )
}
