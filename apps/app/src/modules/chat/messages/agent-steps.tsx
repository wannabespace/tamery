import { CheckListIcon } from '@hugeicons/core-free-icons'
import type { AppMessagePart } from '@tamery/ai/message'
import { plural } from '@tamery/shared/utils'
import { isStaticToolUIPart, isToolUIPart } from 'ai'

import { getLiveLabel, hasLabel } from '../tools/chat-tool-part'
import type { ToolPartActions } from '../tools/chat-tool-types'
import { isSkipped } from '../tools/tool-status'
import { ChatDisclosure } from './chat-disclosure'
import { MessagePart } from './chat-message-part'

type Segment =
  | { kind: 'part'; part: AppMessagePart }
  | { kind: 'steps'; parts: AppMessagePart[] }

const isLegwork = (part: AppMessagePart) => {
  if (part.type === 'reasoning') {
    return true
  }
  if (!isStaticToolUIPart(part)) {
    return false
  }
  switch (part.type) {
    case 'tool-ask_user':
    case 'tool-combine':
    case 'tool-delete_file':
    case 'tool-edit_file':
    case 'tool-execute':
    case 'tool-message_chat':
    case 'tool-query':
    case 'tool-run_command':
    case 'tool-spawn_agent':
    case 'tool-update_memory': {
      return false
    }
    default: {
      return true
    }
  }
}

const isVisible = (part: AppMessagePart) =>
  part.type === 'text' || part.type === 'reasoning'
    ? !!part.text.trim()
    : part.type === 'dynamic-tool' ||
      (isStaticToolUIPart(part) && (!isLegwork(part) || hasLabel(part.type)))

export const hasContent = (parts: AppMessagePart[]) => parts.some(isVisible)

const toSegments = (parts: AppMessagePart[]) => {
  const segments: Segment[] = []
  for (const part of parts.filter(isVisible)) {
    const last = segments.at(-1)
    if (!isLegwork(part)) {
      segments.push({ kind: 'part', part })
    } else if (last?.kind === 'steps') {
      last.parts.push(part)
    } else {
      segments.push({ kind: 'steps', parts: [part] })
    }
  }
  return segments
}

const currentStep = (parts: AppMessagePart[]) => {
  const last = parts.at(-1)
  return last &&
    isStaticToolUIPart(last) &&
    last.state !== 'output-available' &&
    last.state !== 'output-error'
    ? getLiveLabel(last)
    : 'Thinking'
}

const isText = (segment: Segment) =>
  segment.kind === 'part' && segment.part.type === 'text'

const toBlocks = (segments: Segment[]) => {
  const blocks: { prose: boolean; segments: Segment[]; start: number }[] = []
  for (const [index, segment] of segments.entries()) {
    const last = blocks.at(-1)
    if (last && !last.prose && !isText(segment)) {
      last.segments.push(segment)
    } else {
      blocks.push({ prose: isText(segment), segments: [segment], start: index })
    }
  }
  return blocks
}

const isSkippedChange = (part: AppMessagePart) =>
  isStaticToolUIPart(part) && part.type === 'tool-execute' && isSkipped(part)

const getKey = (segment: Segment, index: number) => {
  const part = segment.kind === 'part' ? segment.part : segment.parts[0]
  return part && isToolUIPart(part) ? part.toolCallId : index
}

const showsProgress = (last: Segment | undefined) => {
  if (!last || last.kind === 'steps') {
    return !!last
  }
  const { part } = last
  return (
    part.type === 'text' ||
    (isToolUIPart(part) &&
      part.state !== 'output-available' &&
      part.state !== 'output-error')
  )
}

export const AgentParts = ({
  actions,
  isWorking,
  parts,
}: {
  actions: ToolPartActions
  isWorking: boolean
  parts: AppMessagePart[]
}) => {
  const answer = toSegments(parts.filter((part) => !isSkippedChange(part)))
  // WARN(sync): Keep in sync with `chat-step.ts`, which tells the agent skipped changes sit under the answer.
  const segments: Segment[] = [
    ...answer,
    ...parts
      .filter(isSkippedChange)
      .map((part) => ({ kind: 'part' as const, part })),
  ]
  const render = (segment: Segment, index: number) => {
    const key = getKey(segment, index)
    if (segment.kind === 'part') {
      return <MessagePart key={key} actions={actions} part={segment.part} />
    }
    const isLive = isWorking && index === answer.length - 1
    const [only] = segment.parts
    if (segment.parts.length === 1 && only && !isLive) {
      return <MessagePart key={key} actions={actions} part={only} />
    }
    return (
      <ChatDisclosure
        key={key}
        icon={CheckListIcon}
        label={
          isLive
            ? currentStep(segment.parts)
            : plural(segment.parts.length, 'step')
        }
        live={isLive}
      >
        <div className="flex flex-col gap-1.5">
          {segment.parts.map((part, partIndex) => (
            <MessagePart key={partIndex} actions={actions} part={part} />
          ))}
        </div>
      </ChatDisclosure>
    )
  }
  return (
    <>
      {toBlocks(segments).map(({ prose, start, segments: run }) =>
        prose ? (
          run.map((segment, offset) => render(segment, start + offset))
        ) : (
          <div
            key={run[0] ? getKey(run[0], start) : start}
            className="flex flex-col gap-3 [&>[data-slot=chat-step]+[data-slot=chat-step]]:-mt-1.5"
          >
            {run.map((segment, offset) => render(segment, start + offset))}
          </div>
        )
      )}
      {isWorking && (
        <div className="flex h-6 items-center">
          {!showsProgress(answer.at(-1)) && (
            <span className="text-muted-foreground shimmer text-xs">
              Thinking
            </span>
          )}
        </div>
      )}
    </>
  )
}
