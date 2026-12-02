import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import { catalogSummaryFor } from '@tamery/monaco/query-language'
import type { ConnectionType } from '@tamery/shared/enums/connection-type'
import { SilentFailures } from '@tamery/shared/rpc-client'
import { toError } from '@tamery/shared/utils'
import { renderWithRoot } from '@tamery/ui/lib/render'
import { Effect, Fiber } from 'effect'
import { editor as monacoEditor, Range } from 'monaco-editor'
import type { RefObject } from 'react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { toast } from 'sonner'

import { schemaNotes } from '~/core/schema-notes/notes'
import { api } from '~/lib/api'
import { posthog } from '~/lib/posthog'
import { runtime } from '~/lib/runtime'

import { AiEditZone } from './runner-ai-edit-zone'
import type { Phase } from './runner-ai-edit-zone'

const CARD_HEIGHT = 32
const SHADOW_ROOM = 12
export const useAiEdit = ({
  connectionResourceId,
  connectionType,
  editorRef,
}: {
  connectionResourceId: string
  connectionType: ConnectionType
  editorRef: RefObject<monacoEditor.IStandaloneCodeEditor | null>
}) => {
  const [phase, setPhase] = useState<Phase | null>(null)
  const zoneRef = useRef<{
    id: string
    root: ReturnType<typeof renderWithRoot>['root']
    widget: monacoEditor.IOverlayWidget
    zone: monacoEditor.IViewZone
  } | null>(null)
  const targetRef = useRef<monacoEditor.IEditorDecorationsCollection | null>(
    null
  )
  const requestRef = useRef<Fiber.Fiber<void> | null>(null)

  const target = () => targetRef.current?.getRange(0) ?? null

  const track = (range: Range, reviewing: boolean) => {
    const editor = editorRef.current
    if (!editor) {
      return
    }
    if (!targetRef.current) {
      targetRef.current = editor.createDecorationsCollection()
    }
    targetRef.current.set([
      {
        options: {
          className: reviewing ? 'ai-edit-band' : undefined,
          isWholeLine: true,
          stickiness:
            monacoEditor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
        },
        range,
      },
    ])
  }

  const cancelRequest = () => {
    if (requestRef.current) {
      void runtime.runPromise(Fiber.interrupt(requestRef.current))
      requestRef.current = null
    }
  }

  const close = () => {
    cancelRequest()
    const editor = editorRef.current
    const zone = zoneRef.current
    if (editor && zone) {
      editor.changeViewZones((accessor) => accessor.removeZone(zone.id))
      editor.removeOverlayWidget(zone.widget)
      queueMicrotask(() => zone.root.unmount())
    }
    zoneRef.current = null
    targetRef.current?.clear()
    setPhase(null)
  }

  const closeAndFocus = () => {
    close()
    editorRef.current?.focus()
  }

  const reject = () => {
    const editor = editorRef.current
    const range = target()
    if (editor && range && phase?.kind === 'review') {
      posthog.capture('ai_query_edit_rejected')
      if (editor.getModel()?.getValueInRange(range) === phase.applied) {
        editor.executeEdits('ai-reject', [{ range, text: phase.original }])
      } else {
        toast.info('Kept your edits to the rewrite')
      }
    }
    closeAndFocus()
  }

  const review = (original: string, text: string, fix: boolean) => {
    const editor = editorRef.current
    const model = editor?.getModel()
    const range = target()
    if (!editor || !model || !range) {
      return
    }
    if (model.getValueInRange(range) !== original) {
      toast.info('The statement changed while the AI was working')
      closeAndFocus()
      return
    }
    if (text.trim() === original.trim()) {
      toast.info(fix ? 'The AI found nothing to fix' : 'Nothing to change')
      closeAndFocus()
      return
    }
    editor.executeEdits('ai-edit', [{ range, text }])
    editor.pushUndoStop()
    const startOffset = model.getOffsetAt(range.getStartPosition())
    const rewritten = Range.fromPositions(
      model.getPositionAt(startOffset),
      model.getPositionAt(startOffset + text.length)
    )
    track(rewritten, true)
    editor.revealRangeInCenterIfOutsideViewport(rewritten)
    setPhase({ applied: text, fix, kind: 'review', original })
    editor.focus()
  }

  const request = (
    range: Range,
    pending: Phase,
    call: (input: {
      context: string
      editor: string
      query: string
      type: ConnectionType
    }) => Effect.Effect<string, unknown>
  ) => {
    const model = editorRef.current?.getModel()
    if (!model) {
      return
    }
    const original = model.getValueInRange(range)
    cancelRequest()
    track(range, false)
    if (original.length > AI_QUERY_LIMITS.query) {
      setPhase({
        busy: false,
        error: `AI takes statements up to ${AI_QUERY_LIMITS.query.toLocaleString('en-US')} characters. Select a shorter one.`,
        kind: 'prompt',
      })
      return
    }
    setPhase(pending)
    const startedAt = performance.now()
    const captureGenerated = (success: boolean) =>
      posthog.capture('ai_query_generated', {
        duration_ms: Math.round(performance.now() - startedAt),
        kind: pending.kind,
        success,
        type: connectionType,
      })
    requestRef.current = runtime.runFork(
      Effect.tryPromise({
        catch: toError,
        try: () => catalogSummaryFor(model, original),
      }).pipe(
        Effect.andThen((summary) =>
          schemaNotes.inContext(summary, connectionResourceId)
        ),
        Effect.andThen((context) =>
          call({
            context,
            editor: model.getValue().slice(0, AI_QUERY_LIMITS.query),
            query: original,
            type: connectionType,
          })
        ),
        Effect.match({
          onFailure: (error) => {
            captureGenerated(false)
            setPhase({
              busy: false,
              error: toError(error).message,
              kind: 'prompt',
            })
          },
          onSuccess: (text) => {
            captureGenerated(true)
            review(original, text, pending.kind === 'fixing')
          },
        })
      )
    )
  }

  const open = (range: Range) => {
    close()
    track(range, false)
    setPhase({ busy: false, error: null, kind: 'prompt' })
  }

  const fix = (range: Range, error: string) => {
    posthog.capture('ai_query_fix_requested')
    close()
    editorRef.current?.focus()
    return request(range, { error, kind: 'fixing' }, (input) =>
      api.ai
        .fixQuery({ ...input, error: error.slice(0, AI_QUERY_LIMITS.error) })
        .pipe(Effect.provideService(SilentFailures, true))
    )
  }

  const accept = () => {
    if (phase?.kind === 'review') {
      posthog.capture('ai_query_edit_accepted')
      closeAndFocus()
    }
  }

  const submit = (prompt: string, images: File[]) => {
    posthog.capture('ai_query_edit_requested', { images: images.length })
    const range = target()
    if (range) {
      request(range, { busy: true, error: null, kind: 'prompt' }, (input) =>
        Effect.promise(() =>
          Promise.all(
            images.map(async (file) => ({
              data: new Uint8Array(await file.arrayBuffer()),
              type: file.type,
            }))
          )
        ).pipe(
          Effect.andThen((data) =>
            api.ai.updateQuery({
              ...input,
              images: data,
              prompt: prompt.slice(0, AI_QUERY_LIMITS.prompt),
            })
          ),
          Effect.provideService(SilentFailures, true)
        )
      )
    }
  }

  const resizeZone = (cardHeight: number) => {
    const editor = editorRef.current
    const { current } = zoneRef
    if (!editor || !current) {
      return
    }
    current.zone.heightInPx = cardHeight + SHADOW_ROOM
    editor.changeViewZones((accessor) => accessor.layoutZone(current.id))
  }

  useEffect(() => {
    const editor = editorRef.current
    const range = target()
    if (!editor || !phase || !range) {
      return
    }
    const element = (
      <AiEditZone
        phase={phase}
        onAccept={accept}
        onClose={reject}
        onResize={resizeZone}
        onSubmit={submit}
      />
    )
    if (zoneRef.current) {
      zoneRef.current.root.render(element)
      return
    }
    const { domNode, root } = renderWithRoot(element)
    domNode.style.zIndex = '10'
    // WARN(engine): Monaco marks every view zone aria-hidden, so the card lives in an overlay widget.
    const widget = {
      getDomNode: () => domNode,
      getId: () => 'tamery.ai-edit',
      getPosition: () => null,
    }
    editor.addOverlayWidget(widget)
    const zone = {
      afterLineNumber: range.startLineNumber - 1,
      domNode: document.createElement('div'),
      heightInPx: CARD_HEIGHT + SHADOW_ROOM,
      onDomNodeTop: (top: number) => {
        const { contentLeft, contentWidth } = editor.getLayoutInfo()
        domNode.style.top = `${top}px`
        domNode.style.left = `${contentLeft}px`
        domNode.style.width = `${contentWidth}px`
      },
    }
    editor.changeViewZones((accessor) => {
      zoneRef.current = { id: accessor.addZone(zone), root, widget, zone }
    })
  })

  const closeIfDeleted = useEffectEvent(() => {
    const range = target()
    if (
      range &&
      !editorRef.current?.getModel()?.getValueInRange(range).trim()
    ) {
      close()
    }
  })

  const editing = phase !== null

  useEffect(() => {
    if (!editing) {
      return
    }
    const listener = editorRef.current?.onDidChangeModelContent(() =>
      queueMicrotask(closeIfDeleted)
    )
    return () => listener?.dispose()
  }, [editing, editorRef])

  const closeOnUnmount = useEffectEvent(close)

  useEffect(() => () => closeOnUnmount(), [])

  return {
    accept,
    editing,
    fix,
    open,
    reject,
    reviewing: phase?.kind === 'review' || phase?.kind === 'fixing',
  }
}
