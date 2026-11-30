import { PlusSignIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Button } from '@tamery/ui/components/button'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { Dialog, DialogContent } from '@tamery/ui/components/dialog'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { orpc } from '~/lib/orpc'

import { SafeEntryForm } from './safe-entry-form'
import { SafeEntryRow } from './safe-entry-row'

type Editing = { name: string | null } | null

export const SafeStorageSettings = () => {
  const { data: entries } = useQuery(
    orpc.account.safeEntries.list.queryOptions()
  )
  const [editing, setEditing] = useState<Editing>(null)
  const [shown, setShown] = useState<Editing>(null)
  if (editing && editing !== shown) {
    setShown(editing)
  }

  if (!entries) {
    return null
  }

  return (
    <>
      <SettingsGroup
        title="Entries"
        action={
          entries.length > 0 && (
            <Button
              size="icon-xs"
              variant="ghost-muted"
              aria-label="Add to safe storage"
              onClick={() => setEditing({ name: null })}
            >
              <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} />
            </Button>
          )
        }
      >
        {entries.map((entry) => (
          <SafeEntryRow
            key={entry.name}
            entry={entry}
            onReplace={() => setEditing({ name: entry.name })}
          />
        ))}
        {entries.length === 0 && (
          <SettingsRow
            title="Nothing stored yet"
            description="Keep a card number or a token here, and the AI chat uses it by name in a statement you run, without ever seeing it."
          >
            <Button
              size="sm"
              variant="outline"
              onClick={() => setEditing({ name: null })}
            >
              Add
            </Button>
          </SettingsRow>
        )}
      </SettingsGroup>
      <Dialog
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
        onOpenChangeComplete={(open) => !open && setShown(null)}
      >
        {shown && (
          <DialogContent>
            <SafeEntryForm
              name={shown.name}
              taken={entries.map((entry) => entry.name)}
              onSaved={() => setEditing(null)}
            />
          </DialogContent>
        )}
      </Dialog>
    </>
  )
}
