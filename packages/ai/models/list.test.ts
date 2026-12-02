import { describe, expect, it } from 'bun:test'

import {
  AUTO_CHAT_EFFORTS,
  AUTO_CHAT_MODELS,
  chatModels,
  chatModelVariations,
  DEFAULT_CHAT_MODEL,
  resolveChatEffort,
  resolveCompactAt,
} from './list'
import { parseCompactAt, servesModel } from './settings'

describe('chatModelVariations', () => {
  it('offers every model its default effort', () => {
    for (const { id } of chatModels) {
      const { defaultEffort, efforts } = chatModelVariations(id)
      expect(efforts).toContain(defaultEffort)
    }
  })

  it('gives a model without its own list the shared efforts and default', () => {
    expect(chatModelVariations('anthropic/claude-opus-5.5')).toEqual({
      context: 1_000_000,
      defaultEffort: 'medium',
      efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
    })
  })

  it('gives a model its own efforts and default', () => {
    expect(chatModelVariations('mistralai/mistral-large-4-0')).toMatchObject({
      defaultEffort: 'high',
      efforts: ['high'],
    })
  })
})

it("runs each of Auto's levels at an effort its model supports", () => {
  expect(AUTO_CHAT_EFFORTS).toHaveLength(AUTO_CHAT_MODELS.length)
  for (const [level, effort] of AUTO_CHAT_EFFORTS.entries()) {
    const model = AUTO_CHAT_MODELS[level] ?? DEFAULT_CHAT_MODEL
    expect(chatModelVariations(model).efforts).toContain(effort)
  }
})

describe('resolveChatEffort', () => {
  it('keeps an effort the model supports', () => {
    expect(resolveChatEffort('google/gemini-4-argon', 'high')).toBe('high')
    expect(resolveChatEffort('z-ai/glm-5.3', 'max')).toBe('max')
  })

  it("falls back to the model's default for one it does not", () => {
    expect(resolveChatEffort('google/gemini-4-argon', 'xhigh')).toBe('medium')
    expect(resolveChatEffort('x-ai/grok-4.7', 'max')).toBe('medium')
    expect(resolveChatEffort('z-ai/glm-5.3', 'medium')).toBe('high')
    expect(resolveChatEffort('z-ai/glm-5.3')).toBe('high')
  })
})

describe('resolveCompactAt', () => {
  it("compacts at 80% of the model's window when nothing is picked", () => {
    expect(resolveCompactAt('x-ai/grok-4.7', null)).toBe(400_000)
  })

  it('keeps a picked threshold below that', () => {
    expect(resolveCompactAt('x-ai/grok-4.7', 200_000)).toBe(200_000)
  })

  it("caps a picked threshold at 80% of the model's window", () => {
    expect(resolveCompactAt('x-ai/grok-4.7', 1_000_000)).toBe(400_000)
  })
})

describe('parseCompactAt', () => {
  it('reads a plain number below 1,000 as thousands', () => {
    expect(parseCompactAt('60')).toBe(60_000)
    expect(parseCompactAt('0')).toBe(0)
  })

  it('reads k and m suffixes in any case', () => {
    expect(parseCompactAt('60k')).toBe(60_000)
    expect(parseCompactAt('60K')).toBe(60_000)
    expect(parseCompactAt('1m')).toBe(1_000_000)
    expect(parseCompactAt('1.5k')).toBe(1500)
  })

  it('reads a full number with separators', () => {
    expect(parseCompactAt('60,000')).toBe(60_000)
    expect(parseCompactAt('60 000')).toBe(60_000)
    expect(parseCompactAt('120000')).toBe(120_000)
  })

  it("reads a percentage of the model's window, never without one", () => {
    expect(parseCompactAt('60%', 200_000)).toBe(120_000)
    expect(parseCompactAt('60%')).toBeNull()
  })

  it('refuses negatives and text', () => {
    expect(parseCompactAt('-5')).toBeNull()
    expect(parseCompactAt('abc')).toBeNull()
    expect(parseCompactAt('60 tokens')).toBeNull()
  })

  it('reads a comma or space only as a thousands separator', () => {
    expect(parseCompactAt('1,500,000')).toBe(1_500_000)
    expect(parseCompactAt('60,5k')).toBeNull()
    expect(parseCompactAt('1,5m')).toBeNull()
    expect(parseCompactAt('1 2 3')).toBeNull()
  })

  it('refuses a number too large to hold', () => {
    expect(parseCompactAt('9'.repeat(400))).toBeNull()
    expect(parseCompactAt('9'.repeat(20))).toBeNull()
  })

  it('reads 999 as thousands and 1000 as tokens', () => {
    expect(parseCompactAt('999')).toBe(999_000)
    expect(parseCompactAt('1000')).toBe(1000)
  })

  it('leaves a value over the window for the range check', () => {
    expect(parseCompactAt('2m')).toBe(2_000_000)
    expect(parseCompactAt('150%', 200_000)).toBe(300_000)
  })
})

describe('servesModel', () => {
  const claude = chatModels.find(({ provider }) => provider === 'Anthropic')
  const gpt = chatModels.find(({ provider }) => provider === 'OpenAI')

  it('runs one model on every provider of its maker, and on OpenRouter and Tamery', () => {
    if (!claude || !gpt) {
      throw new Error('The model list lost Anthropic or OpenAI')
    }
    const serves = (
      kind: Parameters<typeof servesModel>[0]['kind'],
      family: string | null = null
    ) => [claude, gpt].map((model) => servesModel({ family, kind }, model))

    expect(serves('anthropic')).toEqual([true, false])
    expect(serves('agent', 'Anthropic')).toEqual([true, false])
    expect(serves('openrouter')).toEqual([true, true])
    expect(serves('tamery')).toEqual([true, true])
    expect(serves('agent')).toEqual([false, false])
    expect(serves('endpoint')).toEqual([false, false])
  })
})

it('gives every model its own series, never an id or Auto', () => {
  const series = chatModels.map((model) => model.series)
  expect(new Set(series).size).toBe(chatModels.length)
  for (const model of chatModels) {
    expect(model.series).toMatch(/^[\w-]+\/[\w-]+$/u)
    expect(chatModels.map(({ id }) => id)).not.toContain(model.series)
  }
})

it('keeps every series in its price class, so a bump never moves a pick up', () => {
  expect(
    Object.fromEntries(
      chatModels.map((model) => [model.series, [model.tier, 'cheap' in model]])
    )
  ).toEqual({
    'anthropic/claude-opus': ['flagship', false],
    'anthropic/claude-fable': ['flagship', false],
    'anthropic/claude-sonnet': ['balanced', false],
    'anthropic/claude-haiku': ['fast', false],
    'openai/gpt-astra': ['balanced', false],
    'openai/gpt-sol': ['balanced', false],
    'openai/gpt-terra': ['balanced', false],
    'openai/gpt-luna': ['fast', false],
    'google/gemini-argon': ['flagship', false],
    'google/gemini-carbon': ['flagship', false],
    'google/gemini-neon': ['balanced', false],
    'google/gemini-hydrogen': ['balanced', false],
    'google/gemini-flash': ['fast', false],
    'x-ai/grok': ['flagship', false],
    'deepseek/deepseek-pro': ['flagship', false],
    'moonshotai/kimi-pro': ['flagship', false],
    'qwen/qwen-max': ['flagship', false],
    'z-ai/glm': ['flagship', false],
    'mistralai/mistral-large': ['flagship', false],
    'z-ai/glm-flash': ['fast', true],
    'deepseek/deepseek-flash': ['fast', true],
    'particle-ai/particle': ['fast', true],
    'minimax/minimax-flash': ['fast', true],
    'qwen/qwen-flash': ['fast', true],
  })
})
