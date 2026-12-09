import { compileSpecStream, defineCatalog } from '@json-render/core'
import type { Spec } from '@json-render/core'
import { defineRegistry, JSONUIProvider, Renderer } from '@json-render/react'
import { schema } from '@json-render/react/schema'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { Badge } from '@tamery/ui/components/badge'
import { Progress } from '@tamery/ui/components/progress'
import { ResponseCodeBlock } from '@tamery/ui/components/response'
import { Separator } from '@tamery/ui/components/separator'
import { cn } from '@tamery/ui/utils/cn'
import { z } from 'zod'

import { LazyResultsChart } from '~/core/table/lazy-results-chart'
import { resultGrid } from '~/core/table/result-grid'

import { ResultGrid } from '../results/result-grid'
import { ToolCard, ToolCardHeader } from '../tools/tool-card'

// WARN(sync): Keep in sync with SPEC_INSTRUCTION (packages/ai/server/features/chat-step.ts): the model learns these props only from there.
const catalog = defineCatalog(schema, {
  actions: {},
  components: {
    Badge: {
      description: 'A short status label',
      props: z.object({
        label: z.string(),
        tone: z.enum(['neutral', 'warning', 'bad']),
      }),
    },
    Card: {
      description: 'A titled group',
      props: z.object({
        description: z.string().nullable(),
        title: z.string().nullable(),
      }),
    },
    Chart: {
      description: 'A bar or line chart of one series',
      props: z.object({
        kind: z.enum(['bar', 'line']),
        points: z.array(z.object({ x: z.string(), y: z.number() })),
        title: z.string(),
      }),
    },
    Grid: {
      description: 'Children in equal columns',
      props: z.object({ columns: z.number() }),
    },
    Heading: {
      description: 'A section title',
      props: z.object({ text: z.string() }),
    },
    Metric: {
      description: 'One headline number',
      props: z.object({
        detail: z.string().nullable(),
        label: z.string(),
        value: z.string(),
      }),
    },
    Progress: {
      description: 'A share of a whole, 0 to 100',
      props: z.object({ label: z.string(), value: z.number() }),
    },
    Separator: { description: 'A divider', props: z.object({}) },
    Stack: {
      description: 'Children in a row or a column',
      props: z.object({ direction: z.enum(['horizontal', 'vertical']) }),
    },
    Table: {
      description: 'Rows of text',
      props: z.object({
        columns: z.array(z.string()),
        rows: z.array(z.array(z.string())),
      }),
    },
    Text: {
      description: 'A paragraph',
      props: z.object({ muted: z.boolean(), text: z.string() }),
    },
  },
})

const BADGE_VARIANTS = {
  bad: 'destructive',
  neutral: 'secondary',
  warning: 'warning',
} as const

const GRID_COLUMNS = [
  'grid-cols-1',
  '@xs:grid-cols-2',
  '@xs:grid-cols-2 @md:grid-cols-3',
  '@xs:grid-cols-2 @md:grid-cols-4',
]

const { registry } = defineRegistry(catalog, {
  components: {
    Badge: ({ props }) => (
      <Badge variant={BADGE_VARIANTS[props.tone]}>{props.label}</Badge>
    ),
    Card: ({ children, props }) => (
      <ToolCard>
        {props.title && <ToolCardHeader title={props.title} />}
        <div className="flex flex-col gap-3 p-3">
          {props.description && (
            <p className="text-muted-foreground">{props.description}</p>
          )}
          {children}
        </div>
      </ToolCard>
    ),
    Chart: ({ props }) => (
      <ToolCard>
        <ToolCardHeader title={props.title} />
        <div className="h-56">
          <LazyResultsChart
            chart={{ kind: props.kind, points: props.points, x: 'x', y: 'y' }}
          />
        </div>
      </ToolCard>
    ),
    Grid: ({ children, props }) => (
      <div
        className={cn(
          'grid gap-3',
          GRID_COLUMNS[Math.min(Math.max(props.columns, 1), 4) - 1]
        )}
      >
        {children}
      </div>
    ),
    Heading: ({ props }) => <h3 className="font-medium">{props.text}</h3>,
    Metric: ({ props }) => (
      <div className="flex flex-col gap-0.5">
        <span className="text-muted-foreground text-xs">{props.label}</span>
        <span className="text-xl font-medium tabular-nums">{props.value}</span>
        {props.detail && (
          <span className="text-muted-foreground text-xs">{props.detail}</span>
        )}
      </div>
    ),
    Progress: ({ props }) => (
      <div className="flex flex-col gap-1.5">
        <div className="flex justify-between gap-3 text-xs">
          <span>{props.label}</span>
          <span className="text-muted-foreground tabular-nums">
            {Math.round(props.value)}%
          </span>
        </div>
        <Progress value={Math.min(Math.max(props.value, 0), 100)} />
      </div>
    ),
    Separator: () => <Separator />,
    Stack: ({ children, props }) => (
      <div
        className={cn(
          'flex gap-3',
          props.direction === 'horizontal'
            ? 'flex-wrap items-center'
            : 'flex-col'
        )}
      >
        {children}
      </div>
    ),
    Table: ({ props }) => (
      <ToolCard>
        <ResultGrid
          chart={null}
          dialect={Dialect.SQLite}
          grid={resultGrid(
            {
              affectedRows: null,
              columns: props.columns,
              rows: props.rows,
              truncated: false,
            },
            ''
          )}
        />
      </ToolCard>
    ),
    Text: ({ props }) => (
      <p className={cn(props.muted && 'text-muted-foreground')}>{props.text}</p>
    ),
  },
})

export const SpecView = ({ code }: { code: string }) => {
  const spec = compileSpecStream<Partial<Spec>>(code)
  if (!(spec.root && spec.elements?.[spec.root])) {
    return <ResponseCodeBlock code={code} language="json" />
  }
  return (
    <div data-mask className="@container flex flex-col gap-3">
      <JSONUIProvider registry={registry} initialState={spec.state}>
        <Renderer spec={spec as Spec} registry={registry} />
      </JSONUIProvider>
    </div>
  )
}
