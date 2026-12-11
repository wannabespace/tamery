import { Delete02Icon, FileEditIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ChatTools } from '@tamery/ai/tools'
import type { FileChange } from '@tamery/chat/file-changes'
import { DECLINED_EDIT } from '@tamery/chat/file-changes'
import type { ChatToolPart } from '@tamery/chat/tool-part'
import { CodeBlock } from '@tamery/ui/components/custom/code-block'
import { InlineCode } from '@tamery/ui/components/custom/inline-code'
import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useSubscription } from 'seitu/react'

import { useTabContext } from '~/core/connection/route'

import { folderQuery } from '../folder/folder'
import { ChatDisclosure } from '../messages/chat-disclosure'
import { fileChanges } from '../session/chat-client'
import { approvalModeValue } from '../stores'
import { CallDecision, useWaitingCall } from './call-decision'
import type { ToolPartActions } from './chat-tool-types'
import { ToolCard, ToolCardHeader } from './tool-card'
import { getStatus, isRunning } from './tool-status'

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
      } as FileChange)
    : null

const getStatusText = (hasFolder: boolean, isChecking: boolean) => {
  if (!hasFolder) {
    return 'Only in the desktop app with its folder'
  }
  return isChecking ? 'Checking for Auto…' : 'Waiting for you'
}

const WaitingFile = ({
  actions,
  call,
  hasFolder,
  icon,
}: {
  actions: Required<
    Pick<NonNullable<ToolPartActions['decide']>, 'file' | 'fileAuto'>
  >
  call: FileChange
  hasFolder: boolean
  icon: typeof FileEditIcon
}) => {
  const isAuto = useSubscription(approvalModeValue) === 'auto'
  const isChecking = useSubscription(fileChanges.fileChangesStore, {
    selector: (changes) => changes[call.toolCallId] === 'checking',
  })
  const { fileAuto } = actions

  useEffect(() => {
    if (isAuto && hasFolder) {
      void fileAuto(call)
    }
  }, [call, fileAuto, hasFolder, isAuto])

  return (
    <ToolCard>
      <ToolCardHeader
        icon={<HugeiconsIcon icon={icon} strokeWidth={2} />}
        title={<span data-mask>{call.input.path}</span>}
        status={getStatusText(hasFolder, isChecking)}
        actions={
          <CallDecision
            canRun={hasFolder && !isChecking}
            onDecide={(approved) => actions.file({ approved, change: call })}
          />
        }
      />
      {call.toolName === 'edit_file' && <Diff input={call.input} />}
    </ToolCard>
  )
}

export const FileEditPart = ({
  actions,
  part,
}: {
  actions: ToolPartActions
  part: EditPart
}) => {
  const { connectionResource } = useTabContext()
  const { data: folder } = useQuery(
    folderQuery(connectionResource.connectionId)
  )
  const { isDecidedElsewhere } = useWaitingCall(part.toolCallId)
  const isSaving = useSubscription(fileChanges.fileChangesStore, {
    selector: (changes) => changes[part.toolCallId] === 'run',
  })
  const icon = part.type === 'tool-delete_file' ? Delete02Icon : FileEditIcon
  const call = getCall(part)

  if (call && !isSaving && !isDecidedElsewhere && actions.decide) {
    return (
      <WaitingFile
        actions={actions.decide}
        call={call}
        hasFolder={!!folder}
        icon={icon}
      />
    )
  }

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
        part.state === 'output-error' && part.errorText === DECLINED_EDIT ? (
          <span className="text-muted-foreground">Declined</span>
        ) : (
          !running && getStatus(part, actions.isLive)
        )
      }
    >
      {part.type === 'tool-edit_file' && part.input && (
        <Diff input={part.input} />
      )}
      {part.state === 'output-error' && part.errorText !== DECLINED_EDIT && (
        <p data-mask className="text-destructive text-xs whitespace-pre-wrap">
          {part.errorText}
        </p>
      )}
    </ChatDisclosure>
  )
}
