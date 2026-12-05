import { PlusSignIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { CHAT_LIMITS } from '@tamery/ai/limits'
import { AttachmentGroup } from '@tamery/ui/components/attachment'
import { Badge } from '@tamery/ui/components/badge'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
} from '@tamery/ui/components/input-group'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'
import { cn } from '@tamery/ui/lib/utils'
import type { FileUIPart } from 'ai'
import type { editor } from 'monaco-editor'
import type { ComponentRef, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { useSubscription } from 'seitu/react'

import { useTabContext } from '~/core/connection/route'
import { getQueryLanguage } from '~/core/runtime/language'
import { posthog } from '~/lib/posthog'
import { RunnerAlertDialog } from '~/modules/runner/components/runner-alert-dialog'
import { useIsOnline } from '~/store'

import { ApprovalModePicker } from '../approval/approval-mode-picker'
import {
  CHAT_COMPOSER_FIELD,
  CHAT_COMPOSER_FORM,
  CHAT_PLACEHOLDER,
  ComposerTextarea,
  releaseStandIn,
  standInText,
} from '../composer-stand-in'
import { MentionHighlight } from '../mentions/mention-highlight'
import type { PromptMention } from '../mentions/prompt-mentions'
import { usePromptMentions } from '../mentions/prompt-mentions'
import { PromptMenu } from '../mentions/prompt-menu'
import type { ChatCommand } from '../mentions/slash-commands'
import { getSlashCommand } from '../mentions/slash-commands'
import { ModelPicker } from '../model/model-picker'
import {
  chatDraftsValue,
  chatDraftWrites,
  chatFilesStore,
  composerFocusRequestStore,
  setChatDraft,
} from '../stores'
import { AttachmentChip } from './attachment-chip'
import { ATTACHMENT_ACCEPT, readAttachments } from './attachments'
import { ComposerNoticeAlert } from './composer-notice'
import { useDictation } from './dictation'
import { DictationButton } from './dictation-button'
import type { ComposerNotice } from './recorder'
import { SendButton } from './send-button'
import { SqlComposer } from './sql-composer'
import { getStatement } from './sql-run'
import { useTypeToFocus } from './use-type-to-focus'

export const ChatInput = ({
  canInterrupt = true,
  chatId,
  isActive,
  isWorking,
  lastPrompt,
  meter,
  onCommand,
  onSend,
  onStop,
  suggestion,
}: {
  canInterrupt?: boolean
  chatId: string
  isActive: boolean
  isWorking: boolean
  lastPrompt?: string
  meter?: ReactNode
  onCommand: (command: ChatCommand) => void
  onSend: (
    text: string,
    mentions: PromptMention[],
    files: FileUIPart[],
    now: boolean
  ) => void
  onStop: () => void
  suggestion?: string
}) => {
  const isOnline = useIsOnline()
  const { connectionResource, dialect } = useTabContext()
  const [text, setText] = useState(
    () => standInText(chatId) ?? chatDraftsValue.get()[chatId]?.text ?? ''
  )
  const statement = getStatement(text)
  const isSql = statement !== null
  const filesStore = chatFilesStore(chatId)
  const files = useSubscription(filesStore)
  const [notice, setNotice] = useState<ComposerNotice | null>(null)
  const [isDropping, setIsDropping] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const sqlEditorRef = useRef<editor.IStandaloneCodeEditor>(null)
  const highlightRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<ComponentRef<typeof RunnerAlertDialog>>(null)
  const runCommand = (command: ChatCommand) => {
    onCommand(command)
    setText('')
  }
  const menu = usePromptMentions({
    onCommand: runCommand,
    setValue: setText,
    textareaRef,
    value: isSql ? '' : text,
  })
  const dictation = useDictation({
    onFailed: setNotice,
    onStarted: () => setNotice(null),
    onText: (words) => {
      setText((current) => {
        if (current.startsWith('!')) {
          return current
        }
        return current.trim() ? `${current.trimEnd()} ${words}` : words
      })
      textareaRef.current?.focus()
    },
  })

  useTypeToFocus({
    composerRef: formRef,
    focus: () => (sqlEditorRef.current ?? textareaRef.current)?.focus(),
    isActive,
  })

  const focusRequest = useSubscription(composerFocusRequestStore)

  useEffect(releaseStandIn, [])

  useEffect(() => {
    chatDraftWrites.schedule(chatId, connectionResource.id, text)
  }, [chatId, connectionResource.id, text])

  useEffect(() => () => chatDraftWrites.flush(chatId), [chatId])

  useEffect(() => {
    const textarea = textareaRef.current
    const sqlEditor = sqlEditorRef.current
    if (!isActive) {
      return
    }
    if (sqlEditor) {
      sqlEditor.focus()
      sqlEditor.setPosition(
        sqlEditor.getModel()?.getFullModelRange().getEndPosition() ?? {
          column: 1,
          lineNumber: 1,
        }
      )
    } else if (textarea) {
      textarea.focus()
      textarea.setSelectionRange(textarea.value.length, textarea.value.length)
    }
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- isSql and focusRequest only trigger the refocus
  }, [focusRequest, isActive, isSql])

  const attach = async (picked: File[]) => {
    const { parts, problem } = await readAttachments(picked, files.length)
    setNotice(problem ? { title: problem } : null)
    if (parts.length > 0) {
      posthog.capture('ai_chat_attachment_added', {
        count: parts.length,
        rejected: picked.length - parts.length,
      })
    }
    filesStore.set((current) =>
      [...current, ...parts].slice(0, CHAT_LIMITS.attachments)
    )
  }

  const isDictating = dictation.isRecording || dictation.isTranscribing
  const canSend =
    (isSql ? !!statement : !!text.trim() || files.length > 0) &&
    isOnline &&
    !isDictating
  const sendsNow = isWorking && canInterrupt
  const submit = (now = false) => {
    const command = isSql ? null : getSlashCommand(text)
    if (command) {
      runCommand(command)
      menu.reset()
      return
    }
    if (!canSend) {
      return
    }
    const send = () => {
      if (isSql) {
        onSend(`!${statement}`, [], [], now)
      } else {
        onSend(text.trim(), menu.sentMentions(), files, now)
        filesStore.set([])
      }
      menu.reset()
      setText('')
      // WARN(race): Sending renames a new chat's tab, and its remounted composer reads the draft before this one's debounced write lands.
      chatDraftWrites.cancel(chatId)
      setChatDraft(chatId, connectionResource.id, '')
      setNotice(null)
    }
    const keywords = isSql
      ? getQueryLanguage(dialect).destructive(statement)
      : []
    if (keywords.length > 0) {
      confirmRef.current?.confirm(keywords, send)
      return
    }
    send()
  }

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a file drop target; + and paste attach by keyboard
    <form
      ref={formRef}
      data-dropping={isDropping || undefined}
      className={cn(
        CHAT_COMPOSER_FORM,
        'data-dropping:[&_[data-slot=input-group]]:focus-ring'
      )}
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
      onDragOver={(event) => {
        if (!isSql && event.dataTransfer.types.includes('Files')) {
          event.preventDefault()
          setIsDropping(true)
        }
      }}
      onDragLeave={(event) => {
        if (
          !(
            event.relatedTarget instanceof Node &&
            event.currentTarget.contains(event.relatedTarget)
          )
        ) {
          setIsDropping(false)
        }
      }}
      onDrop={(event) => {
        setIsDropping(false)
        if (!isSql && event.dataTransfer.files.length > 0) {
          event.preventDefault()
          void attach([...event.dataTransfer.files])
        }
      }}
    >
      <PromptMenu menu={menu} />
      {notice && (
        <ComposerNoticeAlert
          notice={notice}
          onDismiss={() => setNotice(null)}
        />
      )}
      <InputGroup variant="composer">
        {isSql && (
          <InputGroupAddon align="block-start">
            <Badge>SQL</Badge>
            Runs on this database, the agent sees the result
          </InputGroupAddon>
        )}
        {!isSql && files.length > 0 && (
          <InputGroupAddon align="block-start">
            <AttachmentGroup className="flex-1">
              {files.map((file, index) => (
                <AttachmentChip
                  key={file.url}
                  part={file}
                  onRemove={() => {
                    posthog.capture('ai_chat_attachment_removed')
                    filesStore.set((current) => current.toSpliced(index, 1))
                  }}
                />
              ))}
            </AttachmentGroup>
          </InputGroupAddon>
        )}
        <div className={CHAT_COMPOSER_FIELD}>
          {isSql ? (
            <SqlComposer
              editorRef={sqlEditorRef}
              value={text.slice(1)}
              onChange={(sql) => setText(`!${sql}`)}
              onLeave={() => setText(text.slice(1))}
              onSubmit={(now) => submit(canInterrupt && now)}
            />
          ) : (
            <>
              <MentionHighlight
                ref={highlightRef}
                labels={menu.sentMentions().map(({ label }) => label)}
                value={text}
              />
              <ComposerTextarea
                ref={textareaRef}
                // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a multi-line message box whose popup is the mention menu
                role="combobox"
                aria-autocomplete="list"
                aria-controls={menu.listId}
                aria-expanded={menu.isOpen}
                placeholder={
                  dictation.isRecording
                    ? 'Listening…'
                    : (suggestion ?? CHAT_PLACEHOLDER)
                }
                value={text}
                onChange={(event) => {
                  if (event.target.value.startsWith('!')) {
                    dictation.cancel()
                  }
                  setText(event.target.value)
                }}
                onScroll={(event) => {
                  if (highlightRef.current) {
                    highlightRef.current.scrollTop =
                      event.currentTarget.scrollTop
                  }
                }}
                onSelect={(event) => menu.onSelect(event)}
                onPaste={(event) => {
                  if (event.clipboardData.files.length > 0) {
                    event.preventDefault()
                    void attach([...event.clipboardData.files])
                  }
                }}
                onKeyDown={(event) => {
                  if (menu.onKeyDown(event)) {
                    return
                  }
                  if (event.key === 'Escape' && isDictating) {
                    event.preventDefault()
                    dictation.cancel()
                  } else if (
                    event.key === 'Tab' &&
                    !event.shiftKey &&
                    !text &&
                    suggestion
                  ) {
                    event.preventDefault()
                    posthog.capture('ai_chat_suggestion_taken')
                    setText(suggestion)
                  } else if (event.key === 'ArrowUp' && !text && lastPrompt) {
                    event.preventDefault()
                    posthog.capture('ai_chat_prompt_recalled')
                    setText(lastPrompt)
                  } else if (
                    event.key === 'Enter' &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault()
                    submit(canInterrupt && (event.metaKey || event.ctrlKey))
                  }
                }}
              />
            </>
          )}
        </div>
        <InputGroupAddon align="block-end">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            {!isSql && (
              <>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <InputGroupButton
                        size="icon-round"
                        variant="secondary"
                        aria-label="Attach files"
                        onClick={() => fileInputRef.current?.click()}
                      />
                    }
                  >
                    <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} />
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    Attach images or PDFs
                  </TooltipContent>
                </Tooltip>
                <ModelPicker chatId={chatId} />
                <ApprovalModePicker />
              </>
            )}
            <div className="ml-auto flex items-center gap-1">
              {meter}
              {!isSql && (
                <DictationButton dictation={dictation} hasShortcut={isActive} />
              )}
              <SendButton
                canSend={canSend}
                isSql={isSql}
                isWorking={isWorking}
                sendsNow={sendsNow}
                onSend={() => submit(sendsNow)}
                onStop={onStop}
              />
            </div>
          </div>
        </InputGroupAddon>
      </InputGroup>
      <RunnerAlertDialog ref={confirmRef} />
      <input
        ref={fileInputRef}
        type="file"
        hidden
        multiple
        accept={ATTACHMENT_ACCEPT}
        onChange={(event) => {
          void attach([...(event.target.files ?? [])])
          event.target.value = ''
        }}
      />
    </form>
  )
}
