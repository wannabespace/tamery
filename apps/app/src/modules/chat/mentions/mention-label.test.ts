import { expect, test } from 'bun:test'

import type { AppUIMessage } from '@tamery/ai/message'

import { getKeptParts, splitMentions, withoutRepicked } from './mention-label'

const parts: AppUIMessage['parts'] = [
  { text: 'compare @orders with @customers via /skill:audit', type: 'text' },
  {
    filename: 'chart.png',
    mediaType: 'image/png',
    type: 'file',
    url: 'data:image/png;base64,',
  },
  {
    data: {
      connectionId: 'connection',
      definition: null,
      resource: null,
      schema: 'public',
      table: 'orders',
    },
    type: 'data-table',
  },
  {
    data: {
      connectionId: 'connection',
      definition: null,
      resource: null,
      schema: 'public',
      table: 'customers',
    },
    type: 'data-table',
  },
  {
    data: { instructions: 'Check it', name: 'audit', source: 'claude' },
    type: 'data-skill',
  },
]

test('an edit drops the mentions its text no longer names and keeps files', () => {
  expect(getKeptParts(parts, 'count @orders')).toStrictEqual(parts.slice(1, 3))
})

test('an edit naming every mention keeps them all', () => {
  expect(
    getKeptParts(parts, 'compare @orders, @customers with /skill:audit')
  ).toStrictEqual(parts.slice(1))
})

test('an edit that picks another @orders replaces the old one instead of sending both', () => {
  const archived: AppUIMessage['parts'][number] = {
    data: {
      connectionId: 'connection',
      definition: null,
      resource: null,
      schema: 'archive',
      table: 'orders',
    },
    type: 'data-table',
  }
  const kept = getKeptParts(parts, 'count @orders')

  expect(withoutRepicked(kept, [archived])).toStrictEqual(parts.slice(1, 2))
})

test('a label inside a longer word is no mention', () => {
  expect(splitMentions('ops@prod.example.com and @prod.', ['@prod'])).toEqual([
    { isMention: false, text: 'ops@prod.example.com and ' },
    { isMention: true, text: '@prod' },
    { isMention: false, text: '.' },
  ])
})
