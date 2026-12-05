import { RemoveDialog } from '@tamery/ui/components/custom/remove-dialog'

import { getNoteLabel, schemaNotes } from '~/core/schema-notes/notes'
import type { SchemaNote } from '~/core/schema-notes/sync'

export const SchemaNoteDeleteDialog = ({
  note,
  onClose,
}: {
  note: SchemaNote | null
  onClose: () => void
}) => {
  const target = note && getNoteLabel(note)
  return (
    <RemoveDialog
      open={!!note}
      action="Delete"
      title="Delete Note"
      description={
        <>
          Tamery AI stops reading the note on{' '}
          {target ? (
            <span data-mask className="font-semibold">
              {target}
            </span>
          ) : (
            'this database'
          )}
          . This cannot be undone.
        </>
      }
      onClose={onClose}
      onRemove={() => note && schemaNotes.remove(note)}
    />
  )
}
