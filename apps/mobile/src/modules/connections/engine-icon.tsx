import { ConnectionType, Provider } from '@tamery/shared/enums/connection-type'
import { StyleSheet, View } from 'react-native'
import type { SvgProps } from 'react-native-svg'

import {
  CloudflareD1Mark,
  ClickHouseMark,
  DuckDBMark,
  MariaDBMark,
  MongoDBMark,
  MSSQLMark,
  MySQLMark,
  OracleMark,
  PostgresMark,
  SQLiteMark,
  TursoMark,
} from '~/ui/engine-marks'
import { useTheme } from '~/ui/theme'

const MARKS: Record<
  ConnectionType | Provider,
  (props: SvgProps) => React.ReactNode
> = {
  [ConnectionType.ClickHouse]: ClickHouseMark,
  [ConnectionType.DuckDB]: DuckDBMark,
  [ConnectionType.MariaDB]: MariaDBMark,
  [ConnectionType.MongoDB]: MongoDBMark,
  [ConnectionType.MSSQL]: MSSQLMark,
  [ConnectionType.MySQL]: MySQLMark,
  [ConnectionType.Oracle]: OracleMark,
  [ConnectionType.Postgres]: PostgresMark,
  [ConnectionType.SQLite]: SQLiteMark,
  [Provider.CloudflareD1]: CloudflareD1Mark,
  [Provider.MongoDBAtlas]: MongoDBMark,
  [Provider.MotherDuck]: DuckDBMark,
  [Provider.Turso]: TursoMark,
}

// WARN(sync): Marks drawn in `currentColor` take the engine's own colour here.
const MARK_COLORS: Partial<Record<ConnectionType | Provider, string>> = {
  [ConnectionType.ClickHouse]: '#ffcc00',
  [ConnectionType.MariaDB]: '#c0765a',
  [Provider.Turso]: '#4ff8d2',
}

interface EngineIconProps {
  provider?: Provider | null
  size?: number
  type: ConnectionType
}

export const EngineIcon = ({ provider, size = 44, type }: EngineIconProps) => {
  const { colors } = useTheme()
  const key = provider ?? type
  const Mark = MARKS[key]

  return (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: colors.input,
        borderColor: colors.border,
        borderRadius: size * 0.3,
        borderWidth: StyleSheet.hairlineWidth,
        height: size,
        justifyContent: 'center',
        width: size,
      }}
    >
      <Mark color={MARK_COLORS[key]} height={size * 0.54} width={size * 0.54} />
    </View>
  )
}
