import {
  ChartBarLineIcon,
  CheckmarkBadge01Icon,
  DatabaseAddIcon,
  DatabaseIcon,
  TestTube01Icon,
  UserShield01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Button } from '@tamery/ui/components/button'
import { Toolbar, ToolbarButton } from '@tamery/ui/components/toolbar'
import { useQuery } from '@tanstack/react-query'

import { posthog } from '~/core/analytics/posthog'
import { useConnectionContext } from '~/core/connection/route'
import { resourceTablesAndSchemasQueryOptions } from '~/core/queries/tables/list'

const EMPTY_DATABASE_STARTERS = [
  {
    icon: DatabaseAddIcon,
    label: 'Design tables',
    prompt:
      'This database has no tables yet. Ask me what it will store, then propose the tables.',
  },
  {
    icon: TestTube01Icon,
    label: 'Sample data',
    prompt:
      'Create a small sample schema with realistic data that I can practise queries on.',
  },
] as const

const FIRST_CHAT_STARTERS = [
  {
    icon: DatabaseIcon,
    label: 'Database overview',
    prompt:
      'Give me an overview of this database: its main tables, how they relate and what they hold.',
  },
  {
    icon: ChartBarLineIcon,
    label: 'Largest tables',
    prompt:
      'Which tables are the largest by rows and size, and what do they store?',
  },
  {
    icon: UserShield01Icon,
    label: 'Personal data',
    prompt:
      'Find columns that likely hold personal data, such as names, emails, phones or addresses.',
  },
  {
    icon: CheckmarkBadge01Icon,
    label: 'Data quality',
    prompt:
      'Check the main tables for data quality issues: missing values where they are expected, duplicates and rows that point at nothing.',
  },
] as const

const useStarters = (hasChats: boolean) => {
  const { connectionResource } = useConnectionContext()
  const { data: tablesAndSchemas, isPending } = useQuery(
    resourceTablesAndSchemasQueryOptions({ connectionResource })
  )
  if (isPending) {
    return []
  }
  if (tablesAndSchemas?.schemas.every((schema) => !schema.tables.length)) {
    return EMPTY_DATABASE_STARTERS
  }
  return hasChats ? [] : FIRST_CHAT_STARTERS
}

export const ChatStarters = ({
  hasChats,
  onStart,
}: {
  hasChats: boolean
  onStart: (prompt: string) => void
}) => {
  const starters = useStarters(hasChats)

  return (
    starters.length > 0 && (
      <Toolbar
        aria-label="Ways to start"
        className="absolute inset-x-0 top-full mx-3 mt-3 flex-wrap justify-center"
      >
        {starters.map(({ icon, label, prompt }) => (
          <ToolbarButton
            key={label}
            render={<Button variant="outline-muted" size="xs" />}
            onClick={() => {
              posthog.capture('ai_chat_starter_used', { starter: label })
              onStart(prompt)
            }}
          >
            <HugeiconsIcon
              icon={icon}
              strokeWidth={2}
              data-icon="inline-start"
            />
            {label}
          </ToolbarButton>
        ))}
      </Toolbar>
    )
  )
}
