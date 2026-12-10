import { SourceCodeIcon } from '@hugeicons/core-free-icons'
import type { AgentCall } from '@tamery/shared/ai/agent-activity'
import { getDialect } from '@tamery/shared/enums/connection-type'
import { plural } from '@tamery/shared/utils'
import { IconButton } from '@tamery/ui/components/custom/icon-button'
import { SettingsRow } from '@tamery/ui/components/custom/settings-group'
import { formatDistanceStrict } from 'date-fns'

import { getCapabilities } from '~/core/catalog/capabilities'
import { formatDuration } from '~/utils/duration'

import { CallTitle } from './call-title'

const rowsText = ({ connection, rows }: AgentCall) => {
  if (!rows) {
    return null
  }
  const noun = connection?.type
    ? getCapabilities(getDialect(connection.type)).names.row
    : 'row'
  return rows.more ? `${rows.count}+ ${noun}s` : plural(rows.count, noun)
}

const durationText = (ms: number) =>
  ms < 1000 ? `${Math.round(ms)} ms` : formatDuration(ms)

export const ActivityRow = ({
  call,
  now,
  onOpen,
}: {
  call: AgentCall
  now: number
  onOpen: () => void
}) => {
  const subject = call.statement ?? call.detail
  const meta = [
    rowsText(call),
    call.durationMs === null ? null : durationText(call.durationMs),
  ].filter(Boolean)

  return (
    <SettingsRow
      dense
      title={<CallTitle call={call} />}
      description={
        <>
          {subject && (
            <span data-mask className="block truncate font-mono text-xs">
              {subject}
            </span>
          )}
          {meta.length > 0 && (
            <span className="block tabular-nums">{meta.join(' · ')}</span>
          )}
          {call.error && (
            <span data-mask className="text-destructive block truncate">
              {call.error}
            </span>
          )}
        </>
      }
    >
      {call.statement && (
        <IconButton
          icon={SourceCodeIcon}
          label="Show query"
          size="icon-xs"
          variant="ghost-muted"
          onClick={onOpen}
        />
      )}
      <span className="text-muted-foreground text-xs whitespace-nowrap tabular-nums">
        {formatDistanceStrict(call.at, now, { addSuffix: true })}
      </span>
    </SettingsRow>
  )
}
