import { useAtomValue } from '@effect/atom-react'
import { ConnectionIcon } from '@tamery/ui/components/icons/connection-icon'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'
import { Option } from 'effect'
import { AsyncResult } from 'effect/reactivity'

import { useFetchingConfig } from '~/core/connection/fetching'
import type { Connection } from '~/core/connection/sync'
import { connectionVersionAtom } from '~/core/queries/connection/version'

const ConnectionVersion = ({ connection }: { connection: Connection }) => {
  const result = useAtomValue(connectionVersionAtom(connection))
  const version = Option.getOrUndefined(AsyncResult.value(result))
  if (AsyncResult.isInitial(result)) {
    return <span className="animate-pulse">Loading version...</span>
  }
  if (version) {
    return <div className="flex items-center gap-1">{version}</div>
  }
  return <span className="opacity-50">Version cannot be detected</span>
}

export const ConnectionIconWithVersion = ({
  connection,
}: {
  connection: Connection
}) => {
  const { canSend } = useFetchingConfig(connection)

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <ConnectionIcon
            type={connection.type}
            provider={connection.provider}
            className="pointer-events-auto size-5 shrink-0"
          />
        }
      />

      <TooltipContent
        side="left"
        className="pointer-events-auto"
        sideOffset={10}
      >
        <span className="flex items-center gap-1">
          <span className="opacity-50">Version: </span>
          {canSend ? (
            <ConnectionVersion connection={connection} />
          ) : (
            <span className="opacity-50">Version is unavailable</span>
          )}
        </span>
      </TooltipContent>
    </Tooltip>
  )
}
