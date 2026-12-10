import { Alert02Icon, DatabaseIcon, PlayIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ChatTools } from '@tamery/ai/tools'
import { Dialect, getDialect } from '@tamery/shared/enums/connection-type'
import { plural } from '@tamery/shared/utils'
import { CodeBlock } from '@tamery/ui/components/custom/code-block'
import { CopyIconButton } from '@tamery/ui/components/custom/copy-button'
import { IconButton } from '@tamery/ui/components/custom/icon-button'
import { ConnectionIcon } from '@tamery/ui/components/icons/connection-icon'
import { Effect } from 'effect'
import type { ReactNode } from 'react'
import { useState } from 'react'

import { posthog } from '~/core/analytics/posthog'
import type { Connection } from '~/core/connection/sync'
import { getQueryLanguage } from '~/core/runtime/language'
import { ChartToggle } from '~/core/table/chart-toggle'
import { getResultChart } from '~/core/table/result-chart'
import { resultGrid } from '~/core/table/result-grid'

import { Clamped } from '../messages/clamped'
import { openStatement } from '../tools/app-actions'
import { ToolCard, ToolCardHeader } from '../tools/tool-card'
import { getShownSet } from './chat-results'
import { ResultGrid } from './result-grid'

type ResultSets = ChatTools['query']['output']

export const summarize = (sets: ResultSets) => {
  const set = getShownSet(sets)
  if (set) {
    return set.truncated
      ? `${set.rows.length}+ rows`
      : plural(set.rows.length, 'row')
  }
  const counts = sets.flatMap(({ affectedRows }) =>
    affectedRows === null ? [] : [affectedRows]
  )
  if (counts.length === 0) {
    return 'Done'
  }
  return `${plural(
    counts.reduce((sum, count) => sum + count, 0),
    'row'
  )} affected`
}

export type StatementSource =
  | { kind: 'combined' }
  | { connection: Connection; kind: 'connection' }
  | { kind: 'missing' }

const SOURCE_TITLES = {
  combined: 'Combined results',
  missing: 'Deleted connection',
}

const SourceIcon = ({ source }: { source: StatementSource }) =>
  source.kind === 'connection' ? (
    <ConnectionIcon
      type={source.connection.type}
      provider={source.connection.provider}
    />
  ) : (
    <HugeiconsIcon icon={DatabaseIcon} strokeWidth={2} />
  )

export const StatementCard = ({
  error,
  sets,
  source,
  statement,
  status,
  target,
}: {
  error?: string
  sets?: ResultSets
  source: StatementSource
  statement: string | undefined
  status?: ReactNode
  target?: Omit<ChatTools['query']['input'], 'statement'>
}) => {
  const [asChart, setAsChart] = useState(false)
  const connection = source.kind === 'connection' ? source.connection : null
  const dialect = connection ? getDialect(connection.type) : Dialect.SQLite
  const set = sets && getShownSet(sets)
  const grid = set && resultGrid(set, '')
  const chart = grid ? getResultChart(grid.columns, grid.rows) : null

  return (
    <ToolCard>
      <ToolCardHeader
        icon={<SourceIcon source={source} />}
        title={
          source.kind === 'connection' ? (
            <span data-mask>
              {source.connection.name}
              {target?.resource && (
                <span className="text-muted-foreground">
                  {' '}
                  / {target.resource}
                </span>
              )}
            </span>
          ) : (
            SOURCE_TITLES[source.kind]
          )
        }
        status={status ?? (sets && summarize(sets))}
        actions={
          <>
            {chart && <ChartToggle asChart={asChart} onChange={setAsChart} />}
            {statement && (
              <CopyIconButton text={statement} label="Copy SQL" side="top" />
            )}
            {statement && target && connection && (
              <IconButton
                icon={PlayIcon}
                label="Open in a Query tab"
                side="top"
                size="icon-xs"
                variant="ghost-muted"
                onClick={() => {
                  Effect.runSync(openStatement({ ...target, statement }))
                  posthog.capture('ai_chat_statement_opened')
                }}
              />
            )}
          </>
        }
      />
      {statement && (
        <CodeBlock
          className="max-h-40"
          code={statement}
          language={getQueryLanguage(dialect).highlight}
          padding="popup"
          size="xs"
          wrap
        />
      )}
      {error && (
        <div className="flex gap-2 px-3 py-2.5 text-xs">
          <HugeiconsIcon
            icon={Alert02Icon}
            strokeWidth={2}
            className="text-destructive mt-px size-3.5 shrink-0"
          />
          <div data-mask className="flex min-w-0 flex-col items-start">
            <Clamped height="short">
              <p className="whitespace-pre-wrap">{error}</p>
            </Clamped>
          </div>
        </div>
      )}
      {grid && (
        <ResultGrid
          chart={asChart ? chart : null}
          dialect={dialect}
          grid={grid}
        />
      )}
    </ToolCard>
  )
}
