import {
  AiBrain01Icon,
  AiChat02Icon,
  DatabaseIcon,
  FileSearchIcon,
  GlobalSearchIcon,
  HierarchyIcon,
  PlayIcon,
  Search01Icon,
  ServerStack01Icon,
  Wrench01Icon,
} from '@hugeicons/core-free-icons'
import type { ChatToolPart } from '@tamery/chat/tool-part'
import { plural } from '@tamery/shared/utils'
import { InlineCode } from '@tamery/ui/components/custom/inline-code'
import { Response } from '@tamery/ui/components/response'

import { tableTypeIcon } from '~/core/catalog/table-type'

import { LinkedChatPart } from '../chat-links/linked-chat-part'
import { ChatDisclosure } from '../messages/chat-disclosure'
import { MODEL_DISALLOWED_ELEMENTS } from '../messages/model-elements'
import { StatementCard } from '../results/statement-card'
import { ExplainPlan, StatementPart } from '../results/statement-part'
import { SubagentPart } from '../subagents/subagent-part'
import { AskUserPart } from './ask-user-part'
import type { ToolPartActions } from './chat-tool-types'
import { CommandPart } from './command-part'
import { FileEditPart } from './file-edit-part'
import { getLookupDetail } from './lookup-detail'
import { getStatus, isAnsweredByApp, isRunning } from './tool-status'
import { getOwnField } from './utils'
import { WebSources } from './web-sources'

const LABELS: Partial<
  Record<
    ChatToolPart['type'],
    { detail?: string; done: string; live: string; object?: string }
  >
> = {
  'tool-column_values': {
    detail: 'column',
    done: 'Read values of',
    live: 'Reading values of',
    object: 'a column',
  },
  'tool-create_share': {
    detail: 'table',
    done: 'Opened sharing for',
    live: 'Opening sharing for',
    object: 'a table',
  },
  'tool-describe_table': {
    detail: 'table',
    done: 'Read',
    live: 'Reading',
    object: 'a table',
  },
  'tool-explain': {
    done: 'Read the query plan',
    live: 'Reading the query plan',
  },
  'tool-export_result': {
    detail: 'format',
    done: 'Exported a result as',
    live: 'Exporting a result as',
    object: 'a file',
  },
  'tool-list_connections': {
    done: 'Listed connections',
    live: 'Listing connections',
  },
  'tool-list_files': {
    detail: 'contains',
    done: 'Listed files',
    live: 'Listing files',
  },
  'tool-list_tables': {
    detail: 'schema',
    done: 'Listed tables in',
    live: 'Listing tables in',
    object: 'the database',
  },
  'tool-open_query': {
    done: 'Opened a Query tab',
    live: 'Opening a Query tab',
  },
  'tool-open_table': {
    detail: 'table',
    done: 'Opened',
    live: 'Opening',
    object: 'a table',
  },
  'tool-read_chat': {
    done: 'Read an earlier chat',
    live: 'Reading an earlier chat',
  },
  'tool-read_file': {
    detail: 'path',
    done: 'Read',
    live: 'Reading',
    object: 'a file',
  },
  'tool-search_chats': {
    detail: 'query',
    done: 'Searched chats for',
    live: 'Searching chats for',
    object: 'a conversation',
  },
  'tool-search_files': {
    detail: 'text',
    done: 'Searched files for',
    live: 'Searching files for',
    object: 'a text',
  },
  'tool-search_saved_queries': {
    detail: 'query',
    done: 'Searched saved queries for',
    live: 'Searching saved queries for',
    object: 'a query',
  },
  'tool-search_schema': {
    detail: 'query',
    done: 'Searched the schema for',
    live: 'Searching the schema for',
    object: 'names',
  },
  'tool-update_memory': {
    done: 'Updated memory',
    live: 'Updating memory',
  },
  'tool-web_search': {
    detail: 'query',
    done: 'Searched the web for',
    live: 'Searching the web for',
    object: 'an answer',
  },
}

const getDetailValue = (part: ChatToolPart, key: string | undefined) => {
  const value = getOwnField(part.input, key)
  return typeof value === 'string' && value ? value : null
}

export const hasLabel = (type: string) => type in LABELS

const getLabel = (part: ChatToolPart) => {
  const label = LABELS[part.type]
  if (!label) {
    return null
  }
  const detail = getDetailValue(part, label.detail)
  if (detail) {
    return (
      <>
        {label.done} <InlineCode data-mask>{detail}</InlineCode>
      </>
    )
  }
  return label.object ? `${label.done} ${label.object}` : label.done
}

export const getLiveLabel = (part: ChatToolPart) => {
  const label = LABELS[part.type]
  if (!label) {
    return 'Working'
  }
  const object = getDetailValue(part, label.detail) ?? label.object
  return object ? `${label.live} ${object}` : label.live
}

const listAt = (value: unknown, key: string): unknown[] => {
  const found = getOwnField(value, key)
  return Array.isArray(found) ? found : []
}

const counted = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`

const getSummary = (part: ChatToolPart) => {
  if (part.state !== 'output-available') {
    return null
  }
  switch (part.type) {
    case 'tool-list_connections': {
      return Array.isArray(part.output)
        ? plural(part.output.length, 'connection')
        : null
    }
    case 'tool-list_tables': {
      const tables = listAt(part.output, 'schemas').flatMap((schema) =>
        listAt(schema, 'tables')
      )
      return plural(tables.length, 'table')
    }
    case 'tool-describe_table': {
      return plural(listAt(part.output, 'columns').length, 'column')
    }
    case 'tool-search_schema': {
      return counted(
        listAt(part.output, 'tables').length +
          listAt(part.output, 'columns').length,
        'match',
        'matches'
      )
    }
    case 'tool-list_files': {
      return plural(listAt(part.output, 'files').length, 'file')
    }
    case 'tool-search_files': {
      return counted(listAt(part.output, 'matches').length, 'match', 'matches')
    }
    case 'tool-search_saved_queries': {
      return counted(listAt(part.output, 'queries').length, 'query', 'queries')
    }
    case 'tool-search_chats': {
      return plural(listAt(part.output, 'chats').length, 'chat')
    }
    case 'tool-web_search': {
      return plural(part.output.sources.length, 'source')
    }
    default: {
      return null
    }
  }
}

const getIcon = (part: ChatToolPart) => {
  switch (part.type) {
    case 'tool-column_values':
    case 'tool-describe_table':
    case 'tool-list_tables': {
      return tableTypeIcon.table
    }
    case 'tool-search_chats':
    case 'tool-search_saved_queries':
    case 'tool-search_schema': {
      return Search01Icon
    }
    case 'tool-list_files':
    case 'tool-read_file':
    case 'tool-search_files': {
      return FileSearchIcon
    }
    case 'tool-read_chat': {
      return AiChat02Icon
    }
    case 'tool-query': {
      return DatabaseIcon
    }
    case 'tool-list_connections': {
      return ServerStack01Icon
    }
    case 'tool-explain': {
      return HierarchyIcon
    }
    case 'tool-open_query': {
      return PlayIcon
    }
    case 'tool-web_search': {
      return GlobalSearchIcon
    }
    case 'tool-update_memory': {
      return AiBrain01Icon
    }
    default: {
      return Wrench01Icon
    }
  }
}

const getDetail = (part: ChatToolPart) => {
  if (part.type === 'tool-explain' && part.state === 'output-available') {
    return <ExplainPlan input={part.input} sets={part.output} />
  }
  if (part.type === 'tool-web_search' && part.state === 'output-available') {
    return <WebSources sources={part.output.sources} />
  }
  if (part.type === 'tool-update_memory' && part.input?.memory) {
    return (
      <div data-mask>
        <Response disallowedElements={MODEL_DISALLOWED_ELEMENTS}>
          {part.input.memory}
        </Response>
      </div>
    )
  }
  const lookup = getLookupDetail(part)
  if (lookup) {
    return lookup
  }
  if (part.state === 'output-error' && !isAnsweredByApp(part)) {
    return (
      <p data-mask className="text-destructive text-xs whitespace-pre-wrap">
        {part.errorText}
      </p>
    )
  }
  return null
}

export const ToolPart = ({
  actions,
  part,
}: {
  actions: ToolPartActions
  part: ChatToolPart
}) => {
  if (part.type === 'tool-execute' || part.type === 'tool-query') {
    return <StatementPart actions={actions} part={part} />
  }
  if (part.type === 'tool-combine') {
    return (
      <StatementCard
        source={{ kind: 'combined' }}
        error={part.state === 'output-error' ? part.errorText : undefined}
        sets={part.state === 'output-available' ? part.output : undefined}
        statement={part.input?.statement}
        status={getStatus(part, actions.isLive)}
      />
    )
  }
  if (part.type === 'tool-delete_file' || part.type === 'tool-edit_file') {
    return <FileEditPart actions={actions} part={part} />
  }
  if (part.type === 'tool-run_command') {
    return <CommandPart actions={actions} part={part} />
  }
  if (part.type === 'tool-ask_user') {
    return <AskUserPart actions={actions} part={part} />
  }
  if (part.type === 'tool-message_chat') {
    return <LinkedChatPart isLive={actions.isLive} part={part} />
  }
  if (part.type === 'tool-spawn_agent') {
    return <SubagentPart isLive={actions.isLive} part={part} />
  }

  const running = isRunning(part, actions.isLive)
  return (
    <ChatDisclosure
      icon={getIcon(part)}
      label={running ? getLiveLabel(part) : getLabel(part)}
      live={running}
      status={!running && getStatus(part, actions.isLive)}
      summary={getSummary(part)}
    >
      {getDetail(part)}
    </ChatDisclosure>
  )
}
