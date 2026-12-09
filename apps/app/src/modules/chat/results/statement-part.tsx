import type { ChatDataParts, ChatTools } from '@tamery/ai/tools'
import type { ChatToolPart } from '@tamery/chat/tool-part'
import { getDialect } from '@tamery/shared/enums/connection-type'
import { Button } from '@tamery/ui/components/button'
import { Spinner } from '@tamery/ui/components/spinner'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { useQuery } from '@tanstack/react-query'
import type { ComponentRef } from 'react'
import { useRef } from 'react'
import { useSubscription } from 'seitu/react'

import { safeRuns } from '~/core/agent/safe-runs'
import { useCollections } from '~/core/collections'
import { getQueryLanguage } from '~/core/runtime/language'
import { RunnerAlertDialog } from '~/modules/runner/components/runner-alert-dialog'

import { preparedWriteQuery, WriteApproval } from '../approval/write-approval'
import { skippedRunsStore } from '../stores'
import type { ToolPartActions } from '../tools/chat-tool-types'
import { decidedElsewhereStore } from '../tools/tool-call-claim'
import { getStatus, isAnsweredByApp, isSkipped } from '../tools/tool-status'
import type { StatementSource } from './statement-card'
import { StatementCard, summarize } from './statement-card'

const usePartSource = (connectionId: string | undefined): StatementSource => {
  const { connectionsCollection } = useCollections()
  const { data: connection } = useLiveQuery({
    query: (q) =>
      q
        .from({ row: connectionsCollection })
        .where(({ row }) => eq(row.id, connectionId))
        .findOne(),
  })
  return connection ? { connection, kind: 'connection' } : { kind: 'missing' }
}

const usePartTarget = <T extends ChatTools['query']['input']>(
  input: T | undefined
) => {
  const { connectionStringsCollection } = useCollections()
  const { data: connectionString } = useLiveQuery({
    query: (q) =>
      q
        .from({ row: connectionStringsCollection })
        .where(({ row }) => eq(row.connectionId, input?.connectionId))
        .findOne(),
  })
  return (
    input && {
      ...input,
      resource: input.resource ?? connectionString?.defaultResourceName ?? null,
    }
  )
}

export const ExplainPlan = ({
  input,
  sets,
}: {
  input: ChatTools['explain']['input']
  sets: ChatTools['explain']['output']
}) => {
  const source = usePartSource(input.connectionId)
  const target = usePartTarget(input)
  return (
    <StatementCard
      sets={sets}
      source={source}
      statement={input.statement}
      target={target}
    />
  )
}

export const SqlRunCard = ({ data }: { data: ChatDataParts['sql'] }) => {
  const source = usePartSource(data.connectionId)
  const target = usePartTarget(data)
  return (
    <StatementCard
      error={data.error ? safeRuns.shownError(data, data.error) : undefined}
      source={source}
      statement={data.statement}
      sets={data.output ? (safeRuns.shown(data) ?? data.output) : undefined}
      status={
        <span className={data.error ? 'text-destructive' : undefined}>
          {data.output ? `You ran · ${summarize(data.output)}` : 'Failed'}
        </span>
      }
      target={target}
    />
  )
}

const SkippedRun = ({
  input,
  skipped,
  toolCallId,
}: {
  input: ChatTools['execute']['input']
  skipped: NonNullable<ToolPartActions['skipped']>
  toolCallId: string
}) => {
  const { data: write, isPending } = useQuery(
    preparedWriteQuery(input, toolCallId)
  )
  const run = useSubscription(skippedRunsStore, {
    selector: (runs) => runs[toolCallId] ?? null,
  })
  const confirmRef = useRef<ComponentRef<typeof RunnerAlertDialog>>(null)
  const runSkipped = () => {
    const runIt = () => skipped.run(input, toolCallId)
    if (write?.kind !== 'destructive') {
      runIt()
      return
    }
    confirmRef.current?.confirm(
      getQueryLanguage(getDialect(write.connection.type)).destructive(
        input.statement
      ),
      runIt
    )
  }
  if (skipped.ran.has(toolCallId)) {
    return <span className="text-muted-foreground">You ran it</span>
  }
  return (
    <>
      <span className="text-muted-foreground truncate">
        Skipped: Auto runs only a change it is sure you asked for
      </span>
      <Button
        size="xs"
        variant={write?.kind === 'destructive' ? 'destructive' : 'default'}
        disabled={run !== null || isPending}
        onClick={runSkipped}
      >
        {run === 'running' && <Spinner />}
        {run === 'queued' ? 'Queued' : 'Run'}
      </Button>
      <RunnerAlertDialog ref={confirmRef} />
    </>
  )
}

export const StatementPart = ({
  actions,
  part,
}: {
  actions: ToolPartActions
  part: Extract<ChatToolPart, { type: 'tool-execute' | 'tool-query' }>
}) => {
  const { input } = part
  const source = usePartSource(input?.connectionId)
  const target = usePartTarget(
    part.state === 'input-streaming' ? undefined : part.input
  )
  const isDecidedElsewhere = useSubscription(decidedElsewhereStore, {
    selector: (calls) => !!calls[part.toolCallId],
  })
  const awaitsApproval =
    part.type === 'tool-execute' &&
    part.state === 'input-available' &&
    !!actions.decide

  if (part.state === 'input-streaming' && source.kind === 'missing') {
    return null
  }

  let status = getStatus(part, actions.isLive)
  if (awaitsApproval && isDecidedElsewhere) {
    status = (
      <span className="text-muted-foreground">Decided in another window</span>
    )
  } else if (awaitsApproval && actions.decide) {
    status = (
      <WriteApproval
        auto={actions.decide.auto}
        decideWrite={actions.decide.write}
        input={part.input}
        source={source}
        toolCallId={part.toolCallId}
      />
    )
  } else if (isSkipped(part) && target?.statement && actions.skipped) {
    status = (
      <SkippedRun
        input={target}
        skipped={actions.skipped}
        toolCallId={part.toolCallId}
      />
    )
  }

  return (
    <StatementCard
      error={
        part.state === 'output-error' && !isAnsweredByApp(part)
          ? safeRuns.shownError(part.input, part.errorText)
          : undefined
      }
      sets={
        part.state === 'output-available'
          ? (safeRuns.shown(part.input) ?? part.output)
          : undefined
      }
      source={source}
      statement={input?.statement}
      status={status}
      target={target}
    />
  )
}
