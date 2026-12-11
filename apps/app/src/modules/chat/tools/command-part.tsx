import { ComputerTerminal01Icon } from '@hugeicons/core-free-icons'
import { DECLINED_CHANGES } from '@tamery/chat/local-changes'
import type { ChatToolPart } from '@tamery/chat/tool-part'
import { getOS } from '@tamery/shared/format/os'
import { Button } from '@tamery/ui/components/button'
import { CodeBlock } from '@tamery/ui/components/custom/code-block'
import { InlineCode } from '@tamery/ui/components/custom/inline-code'
import { useMutation } from '@tanstack/react-query'
import { useSubscription } from 'seitu/react'

import { ChatDisclosure } from '../messages/chat-disclosure'
import { localChanges } from '../session/chat-client'
import { useWaitingCall } from './call-decision'
import type { ToolPartActions } from './chat-tool-types'
import { getStatus, isRunning } from './tool-status'
import { WaitingChange } from './waiting-change'

type CommandToolPart = Extract<ChatToolPart, { type: 'tool-run_command' }>

const SHELL_LANGUAGE =
  getOS(navigator.userAgent).type === 'windows' ? 'bat' : 'bash'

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
  const { exitCode, stoppedBy } = part.output
  if (stoppedBy === 'timeout') {
    return <span className="text-destructive">Timed out</span>
  }
  return (
    <span className="text-destructive">
      {exitCode === null ? 'Stopped' : `Exit code ${exitCode}`}
    </span>
  )
}

export const CommandPart = ({
  actions,
  part,
}: {
  actions: ToolPartActions
  part: CommandToolPart
}) => {
  const { isDecidedElsewhere } = useWaitingCall(part.toolCallId)
  const isExecuting = useSubscription(localChanges.localChangesStore, {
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
          language={SHELL_LANGUAGE}
          padding="popup"
          size="xs"
          wrap
        />
      </WaitingChange>
    )
  }

  const command = part.input?.command
  const running = isExecuting || isRunning(part, actions.isLive)
  const printed =
    part.state === 'output-available' ? part.output.output.trimEnd() : ''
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
        <CodeBlock
          className="max-h-60"
          code={printed ? `$ ${command}\n${printed}` : `$ ${command}`}
          language="console"
          size="xs"
          wrap
        />
      )}
      {part.state === 'output-available' && part.output.truncated && (
        <p className="text-muted-foreground text-xs">
          Only the last 30,000 characters it printed are kept
        </p>
      )}
      {part.state === 'output-error' && !isDeclined(part) && (
        <p data-mask className="text-destructive text-xs whitespace-pre-wrap">
          {part.errorText}
        </p>
      )}
    </ChatDisclosure>
  )
}
