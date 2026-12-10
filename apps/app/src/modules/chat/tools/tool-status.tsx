import { SKIPPED } from '@tamery/ai/tools'
import { DECLINED } from '@tamery/chat/errors'
import type { ChatToolPart } from '@tamery/chat/tool-part'
import { READ_ONLY } from '@tamery/chat/tool-runs'
import { Button } from '@tamery/ui/components/button'

import { useCollections } from '~/core/collections'

import { askToRun } from '../open-chat'

const isDeclined = (part: ChatToolPart) =>
  part.state === 'output-error' && part.errorText === DECLINED

const isReadOnly = (
  part: ChatToolPart
): part is Extract<ChatToolPart, { state: 'output-error' }> =>
  part.state === 'output-error' && part.errorText === READ_ONLY

export const isSkipped = (part: ChatToolPart) =>
  part.state === 'output-error' && part.errorText === SKIPPED

export const isAnsweredByApp = (part: ChatToolPart) =>
  isDeclined(part) || isReadOnly(part) || isSkipped(part)

export const isRunning = (part: ChatToolPart, isLive: boolean) =>
  isLive && part.state !== 'output-available' && part.state !== 'output-error'

const ReadOnly = ({
  connectionId,
  resource,
  statement,
}: {
  connectionId: string
  resource: string | null
  statement: string
}) => {
  const { connectionStringsCollection, connectionsResourcesCollection } =
    useCollections()
  const name =
    resource ??
    connectionStringsCollection.get(connectionId)?.defaultResourceName ??
    null
  const target = connectionsResourcesCollection.toArray.find(
    (item) => item.connectionId === connectionId && item.name === name
  )
  return (
    <>
      <span className="text-muted-foreground">Read-only</span>
      {target && (
        <Button
          size="xs"
          variant="ghost-muted"
          onClick={() => askToRun({ resourceId: target.id, statement })}
        >
          Open chat
        </Button>
      )}
    </>
  )
}

export const getStatus = (part: ChatToolPart, isLive: boolean) => {
  if (isReadOnly(part) && part.type === 'tool-execute' && part.input) {
    return (
      <ReadOnly
        connectionId={part.input.connectionId}
        resource={part.input.resource}
        statement={part.input.statement}
      />
    )
  }
  if (isDeclined(part)) {
    return <span className="text-muted-foreground">Declined</span>
  }
  if (isSkipped(part)) {
    return <span className="text-muted-foreground">Skipped</span>
  }
  if (part.state === 'output-error') {
    return <span className="text-destructive">Failed</span>
  }
  if (part.state === 'output-available') {
    return null
  }
  return isLive ? (
    <span className="shimmer">Running</span>
  ) : (
    <span className="text-muted-foreground">Not run</span>
  )
}
