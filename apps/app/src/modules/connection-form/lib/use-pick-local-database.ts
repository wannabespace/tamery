import type { LocalDatabase as FoundDatabase } from '@tamery/connection/local-databases/local-database'
import { useSelector } from '@tanstack/react-form'
import { Result } from 'better-result'
import { useRef, useState } from 'react'

import type { RunsOn } from '~/core/runtime/machine/pairing'
import { THIS_COMPUTER } from '~/core/runtime/machine/pairing'

import type { ConnectionForm } from './connection-form'
import type { PasteVia } from './use-paste-connection'

export type LocalDatabase = Omit<FoundDatabase, 'unlock'>

export const usePickLocalDatabase = ({
  form,
  read,
}: {
  form: ConnectionForm
  read: (text: string, via: PasteVia) => void
}) => {
  const unlocking = useRef<string>(null)
  const [withheld, setWithheld] = useState<{ host: string; source: string }>()
  const host = useSelector(form.store, ({ values }) => values.host)

  const pick = async (
    { connectionString, hasPassword, name, source, type }: LocalDatabase,
    machineId: RunsOn
  ) => {
    setWithheld(undefined)
    // oxlint-disable-next-line tamery/no-comments
    // Reset, not merged like a paste: another pick on the same host would keep the previous password, database and options.
    form.reset()
    read(connectionString, 'found')
    form.setFieldValue('runsOn', machineId)
    form.setFieldValue('name', name)
    form.setFieldValue('type', type)
    if (machineId !== THIS_COMPUTER || !window.electron) {
      form.setFieldValue(
        'foundDatabase',
        hasPassword ? { connectionString, source } : null
      )
      return
    }
    if (unlocking.current === connectionString) {
      return
    }
    unlocking.current = connectionString
    const { localDatabases } = window.electron
    const unlock = await Result.tryPromise(() =>
      localDatabases.unlock(connectionString)
    )
    const unlocked = unlock.unwrapOr(null)
    if (unlocking.current !== connectionString) {
      return
    }
    unlocking.current = null
    if (unlocked?.password) {
      form.setFieldValue('password', unlocked.password)
    }
    if (unlocked?.withheld) {
      setWithheld({ host: form.state.values.host, source })
    }
  }

  return {
    passwordWithheldBy: withheld?.host === host ? withheld.source : undefined,
    pick,
  }
}
