import { expect, test } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'

import type { TriggerDraft } from './trigger-draft'
import { getDraft, triggerSchemas } from './trigger-draft'

const messages = (draft: TriggerDraft) =>
  triggerSchemas.body
    .safeParse(draft)
    .error?.issues.map(({ message, path }) => [path.join('.'), message])

test('a trigger draft names one problem at a time, fields before the body', () => {
  const draft = {
    ...getDraft(null, 'public', Dialect.Postgres),
    body: '',
    table: 'users',
  }

  expect(messages(draft)).toEqual([['name', 'Give the trigger a name.']])
  expect(messages({ ...draft, name: 'audit' })).toEqual([
    ['body', 'Write what the trigger runs.'],
  ])
  expect(
    messages({ ...draft, body: 'BEGIN END;', name: 'audit' })
  ).toBeUndefined()
})
