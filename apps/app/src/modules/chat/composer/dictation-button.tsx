import { Mic01Icon, StopIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { InputGroupButton } from '@tamery/ui/components/input-group'
import { Spinner } from '@tamery/ui/components/spinner'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'

import { ShortcutKbd } from '~/core/keyboard/shortcut-kbd'
import { useShortcut } from '~/core/keyboard/use-shortcuts'

import type { useDictation } from './dictation'

export const DictationButton = ({
  dictation,
  hasShortcut,
}: {
  dictation: ReturnType<typeof useDictation>
  hasShortcut: boolean
}) => {
  useShortcut('chatDictate', () => dictation.toggle('keyboard'), {
    enabled: hasShortcut && !dictation.isTranscribing,
    requireReset: true,
  })
  const label = dictation.isRecording ? 'Stop dictation' : 'Dictate'
  if (dictation.isTranscribing) {
    return <Spinner className="text-muted-foreground m-1.25 size-3.5" />
  }

  return (
    <Tooltip shortcut={hasShortcut && <ShortcutKbd shortcut="chatDictate" />}>
      <TooltipTrigger
        render={
          <InputGroupButton
            size="icon-round"
            variant={dictation.isRecording ? 'destructive' : 'ghost-muted'}
            aria-label={label}
            aria-pressed={dictation.isRecording}
            onClick={() => dictation.toggle('button')}
          />
        }
      >
        <HugeiconsIcon
          icon={dictation.isRecording ? StopIcon : Mic01Icon}
          strokeWidth={2}
        />
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  )
}
