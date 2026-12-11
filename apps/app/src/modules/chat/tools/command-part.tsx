import { ComputerTerminal01Icon } from '@hugeicons/core-free-icons'
import { DECLINED_CHANGES } from '@tamery/chat/file-changes'
import type { ChatToolPart } from '@tamery/chat/tool-part'
import { Button } from '@tamery/ui/components/button'
import { CodeBlock } from '@tamery/ui/components/custom/code-block'
import { InlineCode } from '@tamery/ui/components/custom/inline-code'
import { useMutation } from '@tanstack/react-query'
import { useSubscription } from 'seitu/react'

import { ChatDisclosure } from '../messages/chat-disclosure'
import { fileChanges } from '../session/chat-client'
import { useWaitingCall } from './call-decision'
import type { ToolPartActions } from './chat-tool-types'
import { getStatus, isRunning } from './tool-status'
import { WaitingChange } from './waiting-change'

type CommandToolPart = Extract<ChatToolPart, { type: 'tool-run_command' }>

const StopCommand = ({ toolCallId }: { toolCallId: string }) => {
  const { isPending, mutate } = useMutation({
    meta: { event: 'ai_chat_command_stopped' },
    mutationFn: async () =>
      await window.electron?.folders.stopCommand(toolCallId),
    mutationKey: ['electron', 'chat-command-stop'],
  })
  return (
    <Button
      size="xs"
      variant="ghost-muted"
      disabled={isPending}
      onClick={() => mutate()}
    >
      Stop
    </Button>
  )
}

const getVerb = (part: CommandToolPart, running: boolean) => {
  if (running) {
    return 'Running'
  }
  return part.state === 'output-available' ? 'Ran' : 'Command'
}

const isDeclined = (part: CommandToolPart) =>
  part.state === 'output-error' &&
  part.errorText === DECLINED_CHANGES.run_command

const getExit = (part: CommandToolPart) => {
  if (isDeclined(part)) {
    return <span className="text-muted-foreground">Declined</span>
  }
  if (part.state !== 'output-available' || part.output.exitCode === 0) {
    return null
  }
  return (
    <span className="text-destructive">
      {part.output.exitCode === null
        ? 'Stopped'
        : `Exit code ${part.output.exitCode}`}
    </span>
  )
}

const getOutput = (part: CommandToolPart) => {
  if (part.state === 'output-available') {
    return part.output.output.trimEnd()
  }
  return part.state === 'output-error' && !isDeclined(part)
    ? part.errorText
    : null
}

export const CommandPart = ({
  actions,
  part,
}: {
  actions: ToolPartActions
  part: CommandToolPart
}) => {
  const { isDecidedElsewhere } = useWaitingCall(part.toolCallId)
  const isExecuting = useSubscription(fileChanges.fileChangesStore, {
    selector: (changes) => changes[part.toolCallId] === 'run',
  })

  if (
    part.state === 'input-available' &&
    !isExecuting &&
    !isDecidedElsewhere &&
    actions.decide
  ) {
    return (
      <WaitingChange
        actions={actions.decide}
        call={{
          input: part.input,
          toolCallId: part.toolCallId,
          toolName: 'run_command',
        }}
        icon={ComputerTerminal01Icon}
        title="Run a command"
      >
        <CodeBlock
          className="max-h-60"
          code={part.input.command}
          language="bash"
          padding="popup"
          size="xs"
          wrap
        />
      </WaitingChange>
    )
  }

  const command = part.input?.command
  const running = isExecuting || isRunning(part, actions.isLive)
  const output = getOutput(part)
  return (
    <ChatDisclosure
      action={isExecuting && <StopCommand toolCallId={part.toolCallId} />}
      icon={ComputerTerminal01Icon}
      label={
        <>
          {getVerb(part, running)}{' '}
          <InlineCode data-mask>{command ?? 'a command'}</InlineCode>
        </>
      }
      live={running}
      status={!running && (getExit(part) ?? getStatus(part, actions.isLive))}
    >
      {command && (
        <pre
          data-mask
          className="text-muted-foreground max-h-60 overflow-auto font-mono text-xs whitespace-pre-wrap"
        >
          <span className="text-foreground">$ {command}</span>
          {output && `\n${output}`}
        </pre>
      )}
    </ChatDisclosure>
  )
}
