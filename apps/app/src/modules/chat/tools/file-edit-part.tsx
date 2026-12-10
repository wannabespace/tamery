import { FileEditIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ChatTools } from '@tamery/ai/tools'
import type { ChatToolPart } from '@tamery/chat/tool-part'
import { CodeBlock } from '@tamery/ui/components/custom/code-block'
import { InlineCode } from '@tamery/ui/components/custom/inline-code'
import { useQuery } from '@tanstack/react-query'

import { useTabContext } from '~/core/connection/route'

import { folderQuery } from '../folder/folder'
import { ChatDisclosure } from '../messages/chat-disclosure'
import { CallDecision, useWaitingCall } from './call-decision'
import type { ToolPartActions } from './chat-tool-types'
import { DECLINED_EDIT } from './file-edits'
import { ToolCard, ToolCardHeader } from './tool-card'
import { getStatus, isRunning } from './tool-status'

type EditPart = Extract<ChatToolPart, { type: 'tool-edit_file' }>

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

const getLabel = (input: EditPart['input'], running: boolean) => {
  if (running) {
    return 'Editing'
  }
  return input?.oldText ? 'Edited' : 'Created'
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
  const { isDecidedElsewhere, isRunning: isSaving } = useWaitingCall(
    part.toolCallId
  )
  const decide = actions.decide?.file

  if (
    part.state === 'input-available' &&
    !isSaving &&
    !isDecidedElsewhere &&
    decide
  ) {
    return (
      <ToolCard>
        <ToolCardHeader
          icon={<HugeiconsIcon icon={FileEditIcon} strokeWidth={2} />}
          title={<span data-mask>{part.input.path}</span>}
          status={
            folder
              ? 'Waiting for you'
              : 'Only in the desktop app with its folder'
          }
          actions={
            <CallDecision
              canRun={!!folder}
              onDecide={(approved) =>
                decide({
                  approved,
                  call: {
                    input: part.input,
                    toolCallId: part.toolCallId,
                    toolName: 'edit_file',
                  },
                })
              }
            />
          }
        />
        <Diff input={part.input} />
      </ToolCard>
    )
  }

  const running = isSaving || isRunning(part, actions.isLive)
  return (
    <ChatDisclosure
      icon={FileEditIcon}
      label={
        <>
          {getLabel(part.input, running)}{' '}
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
      {part.input && <Diff input={part.input} />}
      {part.state === 'output-error' && part.errorText !== DECLINED_EDIT && (
        <p data-mask className="text-destructive text-xs whitespace-pre-wrap">
          {part.errorText}
        </p>
      )}
    </ChatDisclosure>
  )
}
