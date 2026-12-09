import { getDialect } from '@tamery/shared/enums/connection-type'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@tamery/ui/components/dialog'
import { useMutation } from '@tanstack/react-query'
import { Effect } from 'effect'
import { SecureRandom } from 'effect/crypto'
import { createRef, useEffect, useImperativeHandle, useState } from 'react'

import { getCapabilities } from '~/core/catalog/capabilities'
import { refreshCatalog } from '~/core/connection/refresh-after-run'
import { connectionResourceToQueryParams } from '~/core/runtime/query'
import { runtime } from '~/core/runtime/runtime'

import type { CopyEnd } from './copy-end-label'
import { canCopyHere, CopyEndLabel } from './copy-end-label'
import type { CopyDraft } from './copy-form'
import { CopyForm } from './copy-form'
import type { CopyLogLine } from './copy-log-line'
import {
  appendCopyLog,
  parseCopyLogLine,
  toFailureEntries,
} from './copy-log-line'
import type { CopyStatus } from './copy-progress'
import { CopyProgress } from './copy-progress'
import { CopyRoute } from './copy-route'
import type { TableSelection } from './tables-field'
import { WHOLE_DATABASE } from './tables-field'

interface CopyRun {
  id: string
  selection: TableSelection
  source: CopyEnd
  stop: AbortController
  target: CopyEnd
}

const blankDraft: CopyDraft = { selection: WHOLE_DATABASE, target: null }

export const copyDatabaseDialogRef = createRef<{
  open: (source: CopyEnd) => void
}>()

export const getCopyDatabaseAction = (source: CopyEnd | null) =>
  window.electron &&
  source &&
  getCapabilities(getDialect(source.connection.type)).flags.includes(
    'copyDatabase'
  ) &&
  canCopyHere(source)
    ? () => copyDatabaseDialogRef.current?.open(source)
    : null

const startCopy = async (run: CopyRun) => {
  if (!(canCopyHere(run.source) && canCopyHere(run.target))) {
    throw new Error(
      'Both databases must run on this computer. Set Runs on to This computer for each, then copy again.'
    )
  }
  const [from, to] = await runtime.runPromise(
    Effect.all(
      [
        connectionResourceToQueryParams(run.source.resource),
        connectionResourceToQueryParams(run.target.resource),
      ],
      { concurrency: 'unbounded' }
    )
  )
  run.stop.signal.throwIfAborted()
  run.stop.signal.addEventListener('abort', () => {
    void window.electron?.copyDatabase.cancel(run.id)
  })
  await window.electron?.copyDatabase.start({
    id: run.id,
    scope:
      run.selection.kind === 'tables'
        ? { kind: 'tables', tables: [...run.selection.tables.values()] }
        : run.selection,
    source: from.connectionString,
    target: to.connectionString,
  })
  return Date.now()
}

export const CopyDatabaseDialog = () => {
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState<CopyEnd | null>(null)
  const [draft, setDraft] = useState<CopyDraft>(blankDraft)
  const [entries, setEntries] = useState<CopyLogLine[]>([])

  const copy = useMutation({
    meta: { event: 'database_copied' },
    mutationFn: startCopy,
    onError: (error, run) => {
      if (!run.stop.signal.aborted) {
        setEntries((previous) =>
          appendCopyLog(previous, toFailureEntries(error))
        )
      }
    },
    onMutate: () => setEntries([]),
    onSuccess: (_, run) => {
      void refreshCatalog(run.target.resource)
    },
  })

  const runId = copy.variables?.id
  // WARN(race): Electron delivers a run's last lines after its result, so listen while the run is shown, not until it settles.
  useEffect(
    () =>
      window.electron?.copyDatabase.onLog(({ copyId, line }) => {
        const entry = copyId === runId && parseCopyLogLine(line)
        if (entry) {
          setEntries((previous) => appendCopyLog(previous, [entry]))
        }
      }),
    [runId]
  )

  useImperativeHandle(copyDatabaseDialogRef, () => ({
    open: (next) => {
      copy.reset()
      setSource(next)
      setDraft(blankDraft)
      setOpen(true)
    },
  }))

  const stop = () => copy.variables?.stop.abort()

  let status: CopyStatus = 'copying'
  if (copy.isSuccess) {
    status = 'copied'
  } else if (copy.isError) {
    status = copy.variables?.stop.signal.aborted ? 'stopped' : 'failed'
  }

  return (
    <Dialog
      open={open}
      disablePointerDismissal={copy.isPending}
      onOpenChange={(next) => {
        if (copy.isPending) {
          stop()
        } else {
          setOpen(next)
        }
      }}
    >
      {source && (
        <DialogContent
          className="sm:max-w-xl"
          showCloseButton={!copy.isPending}
        >
          <DialogHeader>
            <DialogTitle>Copy database</DialogTitle>
            <DialogDescription>
              {copy.variables ? (
                <CopyRoute
                  source={source}
                  status={status}
                  target={copy.variables.target}
                />
              ) : (
                <CopyEndLabel {...source} />
              )}
            </DialogDescription>
          </DialogHeader>
          {copy.variables ? (
            <CopyProgress
              entries={entries}
              since={copy.submittedAt}
              copiedAt={copy.data ?? null}
              status={status}
              onBack={() => copy.reset()}
              onStop={stop}
            />
          ) : (
            <CopyForm
              draft={draft}
              source={source}
              onSubmit={(submitted) => {
                setDraft(submitted)
                copy.mutate({
                  ...submitted,
                  id: SecureRandom.uuidV7Unsafe(),
                  source,
                  stop: new AbortController(),
                })
              }}
            />
          )}
        </DialogContent>
      )}
    </Dialog>
  )
}
