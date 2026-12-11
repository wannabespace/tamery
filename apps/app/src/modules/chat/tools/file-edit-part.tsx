import { Delete02Icon, FileEditIcon } from '@hugeicons/core-free-icons'
import type { ChatTools } from '@tamery/ai/tools'
import type { LocalChange } from '@tamery/chat/local-changes'
import { DECLINED_CHANGES } from '@tamery/chat/local-changes'
import type { ChatToolPart } from '@tamery/chat/tool-part'
import { CodeBlock } from '@tamery/ui/components/custom/code-block'
import { InlineCode } from '@tamery/ui/components/custom/inline-code'
import { useSubscription } from 'seitu/react'

import { ChatDisclosure } from '../messages/chat-disclosure'
import { localChanges } from '../session/chat-client'
import { useWaitingCall } from './call-decision'
import type { ToolPartActions } from './chat-tool-types'
import { getStatus, isRunning } from './tool-status'
import { WaitingChange } from './waiting-change'

type EditPart = Extract<
  ChatToolPart,
  { type: 'tool-delete_file' | 'tool-edit_file' }
>

const getLines = (text: string | null | undefined, mark: string) =>
  text ? text.split('\n').map((line) => `${mark}${line}`) : []

const Diff = ({
  input,
}: {
  input: Partial<ChatTools['edit_file']['input']>
}) => (
  <CodeBlock
    className="max-h-60"
    code={[
      ...getLines(input.oldText, '-'),
      ...getLines(input.newText, '+'),
    ].join('\n')}
    language="diff"
    padding="popup"
    size="xs"
    wrap
  />
)

const getLabel = (part: EditPart, running: boolean) => {
  if (part.type === 'tool-delete_file') {
    return running ? 'Deleting' : 'Deleted'
  }
  if (running) {
    return 'Editing'
  }
  return part.input?.oldText ? 'Edited' : 'Created'
}

// WARN(cast): A waiting part's type names its tool and carries that tool's input.
const getCall = (part: EditPart) =>
  part.state === 'input-available'
    ? ({
        input: part.input,
        toolCallId: part.toolCallId,
        toolName: part.type.slice('tool-'.length),
      } as Exclude<LocalChange, { toolName: 'run_command' }>)
    : null

export const FileEditPart = ({
  actions,
  part,
}: {
  actions: ToolPartActions
  part: EditPart
}) => {
  const { isDecidedElsewhere } = useWaitingCall(part.toolCallId)
  const isSaving = useSubscription(localChanges.localChangesStore, {
    selector: (changes) => changes[part.toolCallId] === 'run',
  })
  const icon = part.type === 'tool-delete_file' ? Delete02Icon : FileEditIcon
  const call = getCall(part)

  if (call && !isSaving && !isDecidedElsewhere && actions.decide) {
    return (
      <WaitingChange
        actions={actions.decide}
        call={call}
        icon={icon}
        title={<span data-mask>{call.input.path}</span>}
      >
        {call.toolName === 'edit_file' && <Diff input={call.input} />}
      </WaitingChange>
    )
  }

  const isDeclined =
    part.state === 'output-error' &&
    part.errorText === DECLINED_CHANGES.edit_file
  const running = isSaving || isRunning(part, actions.isLive)
  return (
    <ChatDisclosure
      icon={icon}
      label={
        <>
          {getLabel(part, running)}{' '}
          <InlineCode data-mask>{part.input?.path ?? 'a file'}</InlineCode>
        </>
      }
      live={running}
      status={
        isDeclined ? (
          <span className="text-muted-foreground">Declined</span>
        ) : (
          !running && getStatus(part, actions.isLive)
        )
      }
    >
      {part.type === 'tool-edit_file' && part.input && (
        <Diff input={part.input} />
      )}
      {part.state === 'output-error' && !isDeclined && (
        <p data-mask className="text-destructive text-xs whitespace-pre-wrap">
          {part.errorText}
        </p>
      )}
    </ChatDisclosure>
  )
}
