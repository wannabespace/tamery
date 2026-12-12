import { afterAll, afterEach, expect, it, spyOn } from 'bun:test'

import { Effect } from 'effect'
import { clearMemoizeCache } from 'memoza'

import { fetchCapabilities, getModelCapabilities } from './capability'
import { chatModels } from './list'

const RECORDED = `Model,Display name,eci,eci_ci_low,eci_ci_high,date,Organization,Country (of organization),Model accessibility,Accessibility group,model_versions
Claude Opus 5.5,Claude Opus 5.5,168.51,165.72,171.64,2026-09-22,Anthropic,United States of America,API access,Closed weights,
Claude Fable 5.2,Claude Fable 5.2,173.16,169.73,176.88,2026-11-09,Anthropic,United States of America,API access,Closed weights,
Claude Sonnet 5.5,Claude Sonnet 5.5,166.43,163.8,169.41,2026-09-28,Anthropic,United States of America,API access,Closed weights,
Claude Haiku 5.5,Claude Haiku 5.5,160.19,158.11,162.53,2026-10-07,Anthropic,United States of America,API access,Closed weights,
GPT-6.2 Astra,GPT-6.2 Astra,171.64,168.26,175.45,2026-11-17,OpenAI,United States of America,API access,Closed weights,
GPT-6.2 Sol,GPT-6.2 Sol,162.63,159.55,165.99,2026-11-17,OpenAI,United States of America,API access,Closed weights,
GPT-6.1 Terra,GPT-6.1 Terra,167.35,164.52,170.48,2026-10-26,OpenAI,United States of America,API access,Closed weights,
GPT-6 Luna,GPT-6 Luna,156.4,154.56,158.35,2026-09-22,OpenAI,United States of America,API access,Closed weights,
Gemini 4 Argon,Gemini 4 Argon,166.52,163.83,169.5,2026-10-13,Google DeepMind,United States of America,API access,Closed weights,
Gemini 4 Carbon,Gemini 4 Carbon,169.1,166.14,172.48,2026-11-10,Google DeepMind,United States of America,API access,Closed weights,
Gemini 4 Neon,Gemini 4 Neon,171.79,168.42,175.65,2026-11-18,Google DeepMind,United States of America,API access,Closed weights,
Gemini 4 Hydrogen,Gemini 4 Hydrogen,166.53,163.74,169.59,2026-11-12,Google DeepMind,United States of America,API access,Closed weights,
Gemini 3.8 Flash,Gemini 3.8 Flash,158.8,156.85,160.97,2026-09-02,Google DeepMind,United States of America,API access,Closed weights,
Grok 4.7,Grok 4.7,156.38,154.49,158.39,2026-09-21,xAI,United States of America,API access,Closed weights,
DeepSeek V4 Pro 0813,DeepSeek V4 Pro 0813,155.98,154.1,158.0,2026-08-13,DeepSeek,China,Open weights (unrestricted),Open weights,
Kimi K3.1 Pro,Kimi K3.1 Pro,161.11,158.88,163.52,2026-10-23,Moonshot,China,Open weights (restricted use),Open weights,
Qwen4-Max,Qwen4-Max,159.97,157.73,162.44,2026-11-16,Alibaba,China,API access,Closed weights,
Mistral Large 4,Mistral Large 4,154.6,151.88,157.42,2026-10-29,Mistral AI,France,Open weights (restricted use),Open weights,
GLM-5.4,GLM-5.4,156.77,154.68,159.02,2026-11-23,Z.ai (Zhipu AI),China,API access,Closed weights,
GLM-5.3-Flash,GLM-5.3-Flash,153.76,152.01,155.6,2026-08-20,Z.ai (Zhipu AI),China,Open weights (unrestricted),Open weights,
DeepSeek V4.1 Flash 1017,DeepSeek V4.1 Flash 1017,159.39,157.16,161.82,2026-10-17,DeepSeek,China,Open weights (unrestricted),Open weights,
Gemini 2.0 Flash (Feb 2025),Gemini 2.0 Flash (Feb 2025),133.98,131.62,136.16,2025-02-05,"Google DeepMind,Google",United States of America,API access,Closed weights,
Unscored Model,Unscored Model,,,,2026-11-01,Lab,Nowhere,API access,Closed weights,`

let sheet: Response | Error = new Response(RECORDED)

const fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
  Object.assign(
    () =>
      sheet instanceof Error
        ? Promise.reject(sheet)
        : Promise.resolve(sheet.clone()),
    { preconnect: fetch.preconnect }
  )
)

afterEach(() => {
  clearMemoizeCache(fetchCapabilities)
  sheet = new Response(RECORDED)
})

afterAll(() => {
  fetchSpy.mockRestore()
})

const capabilityOf = async (id: string) =>
  (await Effect.runPromise(getModelCapabilities()))(id)

it('every mapped model names a row of the recorded Epoch AI sheet', async () => {
  const scores = await fetchCapabilities()
  expect(
    chatModels.flatMap((model) =>
      'eci' in model && !scores.has(model.eci) ? [model.eci] : []
    )
  ).toEqual([])
})

it('reads a model its score, quoted fields and all', async () => {
  expect(await capabilityOf('z-ai/glm-5.4')).toBe(156.77)
  const scores = await fetchCapabilities()
  expect(scores.get('Gemini 2.0 Flash (Feb 2025)')).toBe(133.98)
})

it('skips a row without a score', async () => {
  const scores = await fetchCapabilities()
  expect(scores.has('Unscored Model')).toBe(false)
})

it('leaves a model with no mapping unscored', async () => {
  expect(await capabilityOf('openai/gpt-6.3-astra')).toBeNull()
})

it('leaves every model unscored when the sheet fails, instead of throwing', async () => {
  sheet = new Response('nope', { status: 503 })
  expect(await capabilityOf('z-ai/glm-5.4')).toBeNull()
  clearMemoizeCache(fetchCapabilities)
  sheet = new Error('offline')
  expect(await capabilityOf('z-ai/glm-5.4')).toBeNull()
})
