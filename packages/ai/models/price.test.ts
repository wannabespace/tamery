import { afterAll, beforeAll, expect, it, setSystemTime, spyOn } from 'bun:test'

import { Effect } from 'effect'
import { clearMemoizeCache } from 'memoza'

import {
  fetchOpenRouterPrices,
  fetchPrices,
  getModelCost,
  getModelListing,
} from './price'

const openRouterCatalog = {
  data: [
    {
      id: 'minimax/minimax-m3.1-flash',
      pricing: {
        completion: '0.0000003',
        input_cache_read: '0.0000000075',
        overrides: [
          {
            completion: '0.0000003',
            input_cache_read: '0.0000000075',
            prompt: '0.000000075',
            utc_end: 100,
            utc_start: 1500,
          },
          {
            completion: '0.0000006',
            input_cache_read: '0.000000015',
            prompt: '0.00000015',
            utc_end: 1500,
            utc_start: 100,
          },
        ],
        prompt: '0.000000075',
      },
    },
    {
      id: 'deepseek/deepseek-v4.1-flash',
      pricing: {
        completion: '0.000001',
        overrides: [
          {
            completion: '0.0000005',
            prompt: '0.00000005',
            utc_days: ['saturday', 'sunday'],
          },
          {
            completion: '0.000002',
            min_prompt_tokens: 1000,
            prompt: '0.0000002',
          },
        ],
        prompt: '0.0000001',
      },
    },
    {
      id: 'qwen/qwen3.7-flash',
      pricing: {
        completion: '0.0000004',
        overrides: [
          {
            completion: '0.0000008',
            min_prompt_tokens: 32_000,
            prompt: '0.0000002',
          },
          {
            completion: '0.0000016',
            min_prompt_tokens: 256_000,
            prompt: '0.0000004',
          },
        ],
        prompt: '0.0000001',
      },
    },
    { id: 'vendor/variable', pricing: { completion: '-1', prompt: '-1' } },
    { id: 'vendor/blank', pricing: { completion: '', prompt: '0.0000001' } },
    {
      created: 'soon',
      id: 'vendor/garbage',
      pricing: { completion: 'n/a', prompt: '0.0000001' },
    },
    {
      created: 1_790_000_000,
      id: 'particle-ai/particle-1',
      pricing: {
        completion: '0.0000005',
        input_cache_read: '0.00000003',
        prompt: '0.00000007',
      },
    },
  ],
}

const fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
  Object.assign(
    (url: URL | RequestInfo) =>
      Promise.resolve(
        String(url).startsWith('https://openrouter.ai/')
          ? Response.json(openRouterCatalog)
          : Response.json({
              'claude-opus-5': {
                cache_creation_input_token_cost: 6.25e-6,
                cache_read_input_token_cost: 0.5e-6,
                input_cost_per_token: 5e-6,
                output_cost_per_token: 25e-6,
              },
              'claude-opus-5-5': {
                cache_creation_input_token_cost: 6.25e-6,
                cache_read_input_token_cost: 0.5e-6,
                input_cost_per_token: 5e-6,
                output_cost_per_token: 25e-6,
              },
              'openrouter/anthropic/claude-opus-5': {
                cache_creation_input_token_cost: 6.25e-6,
                cache_read_input_token_cost: 0.5e-6,
                input_cost_per_token: 5e-6,
                output_cost_per_token: 25e-6,
              },
            })
      ),
    { preconnect: fetch.preconnect }
  )
)

beforeAll(() => {
  clearMemoizeCache(fetchPrices)
  clearMemoizeCache(fetchOpenRouterPrices)
})

afterAll(() => {
  clearMemoizeCache(fetchPrices)
  clearMemoizeCache(fetchOpenRouterPrices)
  fetchSpy.mockRestore()
  setSystemTime()
})

const usage = {
  inputTokenDetails: {
    cacheReadTokens: 400,
    cacheWriteTokens: 200,
    noCacheTokens: 600,
  },
  inputTokens: 1200,
  outputTokenDetails: { reasoningTokens: 0, textTokens: 100 },
  outputTokens: 100,
  totalTokens: 1300,
}

it('prices uncached, cached and output tokens separately', async () => {
  expect(
    await Effect.runPromise(getModelCost('claude-opus-5', usage))
  ).toBeCloseTo(600 * 5e-6 + 400 * 0.5e-6 + 200 * 6.25e-6 + 100 * 25e-6, 10)
})

it('prices the input a provider reports only as a total, less its cached part', async () => {
  expect(
    await Effect.runPromise(
      getModelCost('claude-opus-5', {
        ...usage,
        inputTokenDetails: {
          ...usage.inputTokenDetails,
          noCacheTokens: undefined,
        },
      })
    )
  ).toBeCloseTo(
    await (Effect.runPromise(
      getModelCost('claude-opus-5', usage)
    ) as Promise<number>),
    10
  )
})

it('matches a dated model id against its base entry', async () => {
  expect(
    await Effect.runPromise(getModelCost('claude-opus-5-20260101', usage))
  ).toBeCloseTo(
    await (Effect.runPromise(
      getModelCost('claude-opus-5', usage)
    ) as Promise<number>),
    10
  )
})

it('matches an OpenRouter model id against its openrouter entry', async () => {
  expect(
    await Effect.runPromise(getModelCost('anthropic/claude-opus-5', usage))
  ).toBeCloseTo(
    await (Effect.runPromise(
      getModelCost('claude-opus-5', usage)
    ) as Promise<number>),
    10
  )
})

it('matches a dotted OpenRouter id and its variant against the bare entry', async () => {
  expect(
    await Effect.runPromise(
      getModelCost('~anthropic/claude-opus-5.5:nitro', usage)
    )
  ).toBeCloseTo(
    await (Effect.runPromise(
      getModelCost('claude-opus-5', usage)
    ) as Promise<number>),
    10
  )
})

it('returns null for a model missing from the price sheet', async () => {
  expect(
    await Effect.runPromise(getModelCost('unknown-model', usage))
  ).toBeNull()
})

it("prices a model missing from LiteLLM at OpenRouter's catalog rate", async () => {
  expect(
    await Effect.runPromise(getModelCost('particle-ai/particle-1:nitro', usage))
  ).toBeCloseTo(600 * 7e-8 + 400 * 3e-8 + 200 * 7e-8 + 100 * 5e-7, 15)
})

it("prices a time-of-day model at the rate of the call's UTC window", async () => {
  setSystemTime(new Date('2026-11-30T16:00:00Z'))
  expect(
    await Effect.runPromise(getModelCost('minimax/minimax-m3.1-flash', usage))
  ).toBeCloseTo(600 * 7.5e-8 + 400 * 7.5e-9 + 200 * 7.5e-8 + 100 * 3e-7, 15)
  setSystemTime(new Date('2026-11-30T09:00:00Z'))
  expect(
    await Effect.runPromise(getModelCost('minimax/minimax-m3.1-flash', usage))
  ).toBeCloseTo(600 * 1.5e-7 + 400 * 1.5e-8 + 200 * 1.5e-7 + 100 * 6e-7, 15)
})

it('prices an override by UTC weekday or prompt size only when it applies', async () => {
  const small = { ...usage, inputTokens: 600 }
  setSystemTime(new Date('2026-11-28T09:00:00Z'))
  expect(
    await Effect.runPromise(getModelCost('deepseek/deepseek-v4.1-flash', small))
  ).toBeCloseTo(800 * 5e-8 + 100 * 5e-7, 15)
  setSystemTime(new Date('2026-11-30T09:00:00Z'))
  expect(
    await Effect.runPromise(getModelCost('deepseek/deepseek-v4.1-flash', small))
  ).toBeCloseTo(600 * 1e-7 + 200 * 1e-7 + 100 * 1e-6, 15)
  expect(
    await Effect.runPromise(getModelCost('deepseek/deepseek-v4.1-flash', usage))
  ).toBeCloseTo(800 * 2e-7 + 100 * 2e-6, 15)
})

it('prices a call at the instant it was requested, not when it is priced', async () => {
  setSystemTime(new Date('2026-11-30T09:00:00Z'))
  expect(
    await Effect.runPromise(
      getModelCost(
        'minimax/minimax-m3.1-flash',
        usage,
        new Date('2026-11-30T00:59:00Z')
      )
    )
  ).toBeCloseTo(600 * 7.5e-8 + 400 * 7.5e-9 + 200 * 7.5e-8 + 100 * 3e-7, 15)
})

it('prices a prompt that passes several size tiers at the highest one', async () => {
  const large = { ...usage, inputTokens: 300_000 }
  expect(
    await Effect.runPromise(getModelCost('qwen/qwen3.7-flash', large))
  ).toBeCloseTo(800 * 4e-7 + 100 * 1.6e-6, 15)
})

it('treats a variable, blank or unreadable OpenRouter rate as an unknown price', async () => {
  expect(
    await Promise.all(
      ['vendor/variable', 'vendor/blank', 'vendor/garbage'].map((model) =>
        Effect.runPromise(getModelCost(model, usage))
      )
    )
  ).toEqual([null, null, null])
})

it('lists a price per 1M tokens with its release date, cache read when listed', async () => {
  const listing = await Effect.runPromise(getModelListing())
  expect(listing('particle-ai/particle-1:nitro')).toEqual({
    created: 1_790_000_000,
    price: { cacheRead: 0.03, input: 0.07, output: 0.5 },
  })
  expect(listing('deepseek/deepseek-v4.1-flash')).toMatchObject({
    created: null,
    price: { cacheRead: null },
  })
})

const listedAt = async (iso: string, modelId: string) =>
  (await Effect.runPromise(getModelListing(new Date(iso))))(modelId).price

it('lists the rate of the current UTC window, ignoring prompt-size overrides', async () => {
  expect(
    await listedAt('2026-11-30T09:00:00Z', 'minimax/minimax-m3.1-flash')
  ).toEqual({ cacheRead: 0.015, input: 0.15, output: 0.6 })
  expect(
    await listedAt('2026-11-30T16:00:00Z', 'minimax/minimax-m3.1-flash')
  ).toEqual({ cacheRead: 0.0075, input: 0.075, output: 0.3 })
  expect(await listedAt('2026-11-30T09:00:00Z', 'qwen/qwen3.7-flash')).toEqual({
    cacheRead: null,
    input: expect.closeTo(0.1, 10),
    output: expect.closeTo(0.4, 10),
  })
})

it('lists no price, never $0, for an unknown or unreadable rate and an unreadable date', async () => {
  const listing = await Effect.runPromise(getModelListing())
  expect(
    ['vendor/variable', 'vendor/blank', 'vendor/garbage', 'vendor/missing'].map(
      listing
    )
  ).toEqual(Array.from({ length: 4 }, () => ({ created: null, price: null })))
})

it('lists no prices instead of waiting on a slow catalog', async () => {
  clearMemoizeCache(fetchOpenRouterPrices)
  fetchSpy.mockImplementationOnce(
    Object.assign(() => Promise.withResolvers<Response>().promise, {
      preconnect: fetch.preconnect,
    })
  )
  const started = performance.now()
  const listing = await Effect.runPromise(getModelListing())
  expect(performance.now() - started).toBeLessThan(3000)
  expect(listing('particle-ai/particle-1')).toEqual({
    created: null,
    price: null,
  })
  clearMemoizeCache(fetchOpenRouterPrices)
})
