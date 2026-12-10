import type { Relation } from '~/core/browse/relations'
import { Icon } from '~/ui/icon'

export const RelationIcon = ({ kind }: { kind: Relation['kind'] }) => (
  <Icon
    name={kind === 'table' ? 'tablecells' : 'eye'}
    size={18}
    tone="mutedForeground"
  />
)
