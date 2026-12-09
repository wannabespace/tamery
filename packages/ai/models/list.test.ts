import { describe, expect, it } from 'bun:test'

import {
  AUTO_CHAT_EFFORTS,
  AUTO_CHAT_MODELS,
  chatModels,
  chatModelVariations,
  DEFAULT_CHAT_MODEL,
  resolveChatEffort,
} from './list'
import { getCompactAt, parseCompactPercent, servesModel } from './settings'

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
    expect(resolveChatEffort('z-ai/glm-5.4', 'max')).toBe('max')
  })

  it("falls back to the model's default for one it does not", () => {
    expect(resolveChatEffort('google/gemini-4-argon', 'xhigh')).toBe('medium')
    expect(resolveChatEffort('x-ai/grok-4.7', 'max')).toBe('medium')
    expect(resolveChatEffort('z-ai/glm-5.4', 'medium')).toBe('high')
    expect(resolveChatEffort('z-ai/glm-5.4')).toBe('high')
  })
})

describe('parseCompactPercent', () => {
  it('reads a whole percent', () => {
    expect(parseCompactPercent('60')).toBe(60)
    expect(parseCompactPercent(' 10 ')).toBe(10)
  })

  it('refuses fractions, units, negatives, text and long numbers', () => {
    expect(parseCompactPercent('60.5')).toBeNull()
    expect(parseCompactPercent('60%')).toBeNull()
    expect(parseCompactPercent('-5')).toBeNull()
    expect(parseCompactPercent('abc')).toBeNull()
    expect(parseCompactPercent('9'.repeat(20))).toBeNull()
  })
})

describe('getCompactAt', () => {
  it('takes the percent of the window, 80% by default', () => {
    expect(getCompactAt(1_000_000, 30)).toBe(300_000)
    expect(getCompactAt(1_000_000, null)).toBe(800_000)
  })

  it('never compacts below 50K', () => {
    expect(getCompactAt(128_000, 10)).toBe(50_000)
  })
})

describe('servesModel', () => {
  const claude = chatModels.find(({ provider }) => provider === 'Claude')
  const gpt = chatModels.find(({ provider }) => provider === 'OpenAI')

  it('runs one model on every provider of its maker, and on OpenRouter and Tamery', () => {
    if (!claude || !gpt) {
      throw new Error('The model list lost Anthropic or OpenAI')
    }
    const serves = (
      kind: Parameters<typeof servesModel>[0]['kind'],
      family: string | null = null
    ) => [claude, gpt].map((model) => servesModel({ family, kind }, model))

    expect(serves('claude')).toEqual([true, false])
    expect(serves('agent', 'Claude')).toEqual([true, false])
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
    'minimax/minimax': ['flagship', false],
    'mistralai/mistral-large': ['flagship', false],
    'z-ai/glm-flash': ['fast', true],
    'deepseek/deepseek-flash': ['fast', true],
    'particle-ai/particle': ['fast', true],
    'minimax/minimax-flash': ['fast', true],
    'qwen/qwen-flash': ['fast', true],
  })
})
