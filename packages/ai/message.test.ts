import { expect, it } from 'bun:test'

import type { AppUIMessage } from './message'
import { failureReason, mergeMessages } from './message'

const message = (id: string, role: AppUIMessage['role'] = 'user') => ({
  id,
  parts: [{ text: id, type: 'text' as const }],
  role,
})

const ids = (messages: AppUIMessage[]) => messages.map(({ id }) => id)

it('keeps a live message the server never stored where it was sent', () => {
  const stored = [message('q1'), message('a1', 'assistant'), message('q2')]
  expect(
    ids(mergeMessages(stored, [message('refused'), ...stored.slice(2)]))
  ).toEqual(['q1', 'a1', 'refused', 'q2'])
})

it('puts live messages newer than every stored one last', () => {
  expect(
    ids(
      mergeMessages(
        [message('q1')],
        [message('q2'), message('a2', 'assistant')]
      )
    )
  ).toEqual(['q1', 'q2', 'a2'])
})

it('keeps a refused live message after the turn it followed when another window stored a newer one', () => {
  const stored = [message('q1'), message('a1', 'assistant'), message('other')]
  expect(
    ids(mergeMessages(stored, [...stored.slice(0, 2), message('refused')]))
  ).toEqual(['q1', 'a1', 'refused', 'other'])
})

it("never reads Tamery's own limit upstream as the user's credits running out", () => {
  expect(failureReason({ kind: 'tamery', status: 'limited' })).toBe(
    'couldn’t answer'
  )
  expect(failureReason({ kind: 'openai', status: 'limited' })).toBe(
    'hit its limit'
  )
})
