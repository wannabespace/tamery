import {
  AiBrain01Icon,
  AiChat02Icon,
  ArrowRight01Icon,
  BookOpen01Icon,
  ChatAdd01Icon,
  Copy01Icon,
  Layers01Icon,
  ReloadIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { ConnectionIcon } from '@tamery/ui/components/icons/connection-icon'

import { tableTypeIcon } from '~/core/catalog/table-type'
import { RowActionButton } from '~/modules/runner/components/popover-list'

import type { PromptSuggestion } from './prompt-mentions'
import type { ChatCommand } from './slash-commands'

const COMMAND_ICONS = {
  compact: Layers01Icon,
  copy: Copy01Icon,
  model: AiBrain01Icon,
  new: ChatAdd01Icon,
  retry: ReloadIcon,
} satisfies Record<ChatCommand, unknown>

export const SuggestionContent = ({
  onExpand,
  suggestion,
}: {
  onExpand: () => void
  suggestion: PromptSuggestion
}) => {
  if (suggestion.kind === 'command') {
    return (
      <>
        <HugeiconsIcon
          icon={COMMAND_ICONS[suggestion.command]}
          strokeWidth={2}
        />
        <span>/{suggestion.command}</span>
        <span className="text-muted-foreground ml-auto">
          {suggestion.label}
        </span>
      </>
    )
  }
  if (suggestion.kind === 'skill') {
    const { mention } = suggestion
    return (
      <>
        <HugeiconsIcon icon={BookOpen01Icon} strokeWidth={2} />
        <span className="shrink-0">{mention.label}</span>
        <span className="text-muted-foreground min-w-0 flex-1 truncate">
          {mention.skill.description}
        </span>
        <span className="text-muted-foreground/70 shrink-0">
          {mention.skill.source}
        </span>
      </>
    )
  }
  if (suggestion.kind === 'chat') {
    return (
      <>
        <HugeiconsIcon icon={AiChat02Icon} strokeWidth={2} />
        <span data-mask className="truncate">
          {suggestion.mention.chat.title}
        </span>
      </>
    )
  }
  if (suggestion.kind === 'connection' && suggestion.isResource) {
    const { connection } = suggestion.mention
    return (
      <>
        <ConnectionIcon type={connection.type} />
        <span data-mask className="truncate">
          {connection.resource}
        </span>
        {suggestion.connectionLabel && (
          <span data-mask className="text-muted-foreground truncate">
            {suggestion.connectionLabel}
          </span>
        )}
      </>
    )
  }
  if (suggestion.kind === 'connection') {
    const { connection } = suggestion.mention
    return (
      <>
        <ConnectionIcon type={connection.type} />
        <span data-mask className="truncate">
          {connection.name}
        </span>
        {connection.resource && (
          <span data-mask className="text-muted-foreground truncate">
            {connection.resource}
          </span>
        )}
        {suggestion.expandable && (
          <span className="-my-0.5 ml-auto flex shrink-0">
            <RowActionButton
              icon={ArrowRight01Icon}
              label="Other resources"
              onSelect={onExpand}
            />
          </span>
        )}
      </>
    )
  }
  const { table } = suggestion.mention
  return (
    <>
      <HugeiconsIcon icon={tableTypeIcon.table} strokeWidth={2} />
      <span data-mask className="truncate">
        {table.table}
      </span>
      {suggestion.showsSchema && (
        <span data-mask className="text-muted-foreground truncate">
          {table.schema}
        </span>
      )}
    </>
  )
}
