import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import type { SchemaNoteText } from '@tamery/ai/schema-notes'
import { formatSchemaNotes, getNoteScope } from '@tamery/ai/schema-notes'
import { Effect } from 'effect'
import { SecureRandom } from 'effect/crypto'

import { posthog } from '~/core/analytics/posthog'
import { getCollections, mutateOffline } from '~/core/collections'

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
        id: SecureRandom.uuidV7Unsafe(),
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
  inContext: Effect.fn(function* inContext(
    context: string,
    connectionResourceId: string
  ) {
    const notes = yield* Effect.promise(() =>
      getCollections().schemaNotesCollection.toArrayWhenReady()
    )
    // WARN(contract): Notes go first, so the cut to the AI routes' limit trims the schema, never the notes.
    return [
      formatSchemaNotes(
        notes.filter(
          (note) => note.connectionResourceId === connectionResourceId
        )
      ),
      context,
    ]
      .filter(Boolean)
      .join('\n\n')
      .slice(0, AI_QUERY_LIMITS.context)
  }),
  remove: (note: SchemaNote) => {
    posthog.capture('schema_note_removed', { kind: getNoteScope(note).kind })
    return mutateOffline(() =>
      getCollections().schemaNotesCollection.delete(note.id)
    )
  },
}
