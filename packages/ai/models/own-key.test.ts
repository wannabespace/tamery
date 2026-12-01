import { expect, it, spyOn } from 'bun:test'

import { generateText } from 'ai'

import { chatModelFor } from './own-key'

const routing = { auto: false, fast: false }

const sentBody = async (id: Parameters<typeof chatModelFor>[0]) => {
  const fetch = spyOn(globalThis, 'fetch').mockRejectedValue(new Error('sent'))
  await generateText({
    maxRetries: 0,
    model: chatModelFor(id, routing, { key: 'sk-test', provider: 'openai' }),
    prompt: 'Hi',
  }).catch(() => null)
  const [, init] = fetch.mock.calls[0] ?? []
  fetch.mockRestore()
  return JSON.parse(String(init?.body))
}

it('runs a Pro pick on an OpenAI key as its base model in pro reasoning mode', async () => {
  expect(await sentBody('openai/gpt-6.2-sol-pro')).toMatchObject({
    model: 'gpt-6.2-sol',
    reasoning: { mode: 'pro' },
  })
})

it('runs any other pick on an OpenAI key as itself in standard mode', async () => {
  const body = await sentBody('openai/gpt-6.2-sol')
  expect(body.model).toBe('gpt-6.2-sol')
  expect(body.reasoning?.mode).toBeUndefined()
})
