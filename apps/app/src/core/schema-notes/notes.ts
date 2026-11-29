import type { SchemaNoteText } from '@tamery/ai/schema-notes'
import { formatSchemaNotes, getNoteScope } from '@tamery/ai/schema-notes'
import { v7 } from 'uuid'

import { getCollections, mutateOffline } from '~/core/collections'
import { posthog } from '~/lib/posthog'

import type { SchemaNote } from './sync'

type NoteTarget = Pick<
  SchemaNote,
  'column' | 'connectionResourceId' | 'schema' | 'table'
>

export const getNoteLabel = (target: Omit<SchemaNoteText, 'note'>) => {
  const scope = getNoteScope(target)
  if (scope.kind === 'database') {
    return null
  }
  return scope.kind === 'column'
    ? `${scope.table}.${scope.column}`
    : scope.table
}

export const schemaNotes = {
  add: (target: NoteTarget & { note: string }, source: 'agent' | 'manual') => {
    posthog.capture('schema_note_added', {
      kind: getNoteScope(target).kind,
      source,
    })
    return mutateOffline(() =>
      getCollections().schemaNotesCollection.insert({
        ...target,
        createdAt: new Date(),
        id: v7(),
        updatedAt: new Date(),
      })
    )
  },
  edit: (note: SchemaNote, text: string) => {
    posthog.capture('schema_note_edited', { kind: getNoteScope(note).kind })
    return mutateOffline(() =>
      getCollections().schemaNotesCollection.update(note.id, (draft) => {
        draft.note = text
        draft.updatedAt = new Date()
      })
    )
  },
  inContext: (context: string, connectionResourceId: string) =>
    [
      context,
      formatSchemaNotes(
        getCollections().schemaNotesCollection.toArray.filter(
          (note) => note.connectionResourceId === connectionResourceId
        )
      ),
    ]
      .filter(Boolean)
      .join('\n\n'),
  remove: (note: SchemaNote) => {
    posthog.capture('schema_note_removed', { kind: getNoteScope(note).kind })
    return mutateOffline(() =>
      getCollections().schemaNotesCollection.delete(note.id)
    )
  },
}
