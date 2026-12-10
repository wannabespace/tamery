import type { ChatTools } from '@tamery/ai/tools'
import { safeStorage } from '@tamery/shared/ai/safe-storage'
import { getDialect } from '@tamery/shared/enums/connection-type'
import { plural } from '@tamery/shared/utils'
import { Button } from '@tamery/ui/components/button'
import { Spinner } from '@tamery/ui/components/spinner'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'
import { cn } from '@tamery/ui/utils/cn'
import {
  queryOptions,
  useIsMutating,
  useMutation,
  useQuery,
} from '@tanstack/react-query'
import { useEffect } from 'react'
import { useSubscription } from 'seitu/react'

import { agentDatabase } from '~/core/agent/database'
import { posthog } from '~/core/analytics/posthog'
import { queryClient } from '~/core/api/query-client'
import { runtime } from '~/core/runtime/runtime'

import type { StatementSource } from '../results/statement-card'
import { approvalModeValue, hasDecidedChangeValue } from '../stores'
import type { ToolPartActions } from '../tools/chat-tool-types'
import { autoApprovalsStore, estimateKey } from './auto-approval'

const AUTO_NOTES = { checking: 'Auto is checking', run: 'Auto is running it' }

export const preparedWriteQuery = (
  input: ChatTools['execute']['input'],
  toolCallId: string
) =>
  queryOptions({
    queryFn: () => runtime.runPromise(agentDatabase.prepareWrite(input)),
    queryKey: ['agent-write-prepare', toolCallId],
    retry: false,
    staleTime: Infinity,
    throwOnError: false,
  })

export const WriteApproval = ({
  auto,
  decideWrite,
  input,
  source,
  toolCallId,
}: {
  auto: NonNullable<ToolPartActions['decide']>['auto']
  decideWrite: NonNullable<ToolPartActions['decide']>['write']
  input: ChatTools['execute']['input']
  source: StatementSource
  toolCallId: string
}) => {
  const { data: write } = useQuery(preparedWriteQuery(input, toolCallId))
  const destructive = write?.kind === 'destructive'
  const isAuto = useSubscription(approvalModeValue) === 'auto'
  const hasDecided = useSubscription(hasDecidedChangeValue)
  const approval = useSubscription(autoApprovalsStore, {
    selector: (approvals) => approvals[toolCallId] ?? null,
  })
  const decision = {
    destructive,
    dialect:
      source.kind === 'connection' ? getDialect(source.connection.type) : null,
  }
  const estimate = useQuery({
    enabled: !!write,
    queryFn: ({ signal }) =>
      write ? runtime.runPromise(write.estimate, { signal }) : null,
    queryKey: estimateKey(toolCallId),
    retry: false,
    staleTime: Infinity,
  })
  const runKey = ['agent-write', toolCallId]
  const isRunning =
    useIsMutating({ mutationKey: runKey }) > 0 || approval === 'run'
  const run = useMutation({
    meta: { event: 'ai_chat_write_run' },
    mutationKey: runKey,
    mutationFn: async () => {
      await queryClient.cancelQueries({ queryKey: estimateKey(toolCallId) })
      return decideWrite({ approved: true, input, toolCallId })
    },
  })

  useEffect(() => {
    if (isAuto) {
      void auto({ input, toolCallId })
    }
  }, [auto, input, isAuto, toolCallId])

  const note = approval && AUTO_NOTES[approval]
  const safeNames = safeStorage.names(input.statement)

  const hint = [
    note,
    estimate.data?.kind === 'rows' && `~${plural(estimate.data.rows, 'row')}`,
    !isAuto &&
      !hasDecided &&
      safeNames.length === 0 &&
      'Changes wait for Run unless Auto is on',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <>
      {safeNames.length > 0 && (
        <span className="truncate">
          Waits for Run: uses <span data-mask>{safeNames.join(', ')}</span> from
          safe storage, and the AI gets row counts only, never values
        </span>
      )}
      {hint && (
        <span className={cn('truncate', approval === 'checking' && 'shimmer')}>
          {hint}
        </span>
      )}
      <Button
        size="xs"
        variant="ghost-muted"
        disabled={isRunning}
        onClick={() => {
          posthog.capture('ai_chat_write_declined', decision)
          hasDecidedChangeValue.set(true)
          void decideWrite({ approved: false, input, toolCallId })
        }}
      >
        Decline
      </Button>
      <Tooltip disabled={!destructive}>
        <TooltipTrigger
          render={
            <Button
              size="xs"
              variant={destructive ? 'destructive' : 'default'}
              disabled={isRunning}
              onClick={() => {
                posthog.capture('ai_chat_write_approved', decision)
                hasDecidedChangeValue.set(true)
                run.mutate()
              }}
            />
          }
        >
          {isRunning && <Spinner />}
          Run
        </TooltipTrigger>
        <TooltipContent side="top">
          Changes or removes existing data or schema
        </TooltipContent>
      </Tooltip>
    </>
  )
}
