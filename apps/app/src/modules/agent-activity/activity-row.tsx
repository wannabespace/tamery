import { SourceCodeIcon } from '@hugeicons/core-free-icons'
import { IconButton } from '@tamery/ui/components/custom/icon-button'
import { SettingsRow } from '@tamery/ui/components/custom/settings-group'
import { formatDistanceStrict } from 'date-fns'

import { plural } from '~/utils/plural'

import type { ActivityEntry } from './call-title'
import { CallTitle } from './call-title'

export const ActivityRow = ({
  entry,
  now,
  onOpen,
}: {
  entry: ActivityEntry
  now: number
  onOpen: () => void
}) => {
  const { call } = entry
  const subject = call.query ?? call.detail

  return (
    <SettingsRow
      dense
      title={<CallTitle {...entry} />}
      description={
        <>
          {subject && (
            <span data-mask className="block truncate font-mono text-xs">
              {subject}
            </span>
          )}
          <span className="block tabular-nums">
            {call.rows !== null && `${plural(call.rows, 'row')} · `}
            {call.durationMs.toFixed(0)} ms
          </span>
          {call.error && (
            <span data-mask className="text-destructive block truncate">
              {call.error}
            </span>
          )}
        </>
      }
    >
      {call.query && (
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
