import { expect, test } from 'bun:test'

import { createAgentReport } from './acp-report'

const model = (currentValue: string) => ({
  category: 'model',
  currentValue,
  id: 'model',
  name: 'Model',
  options: [
    { description: 'Opus 5.5', name: 'Default', value: 'default' },
    { name: 'Sonnet 5.5', value: 'sonnet' },
  ],
  type: 'select' as const,
})
const effort = (currentValue: string) => ({
  category: 'thought_level',
  currentValue,
  id: 'effort',
  name: 'Effort',
  options: [
    { name: 'Default', value: 'default' },
    { name: 'High', value: 'high' },
  ],
  type: 'select' as const,
})

test('a turn reports the model behind the default, the last context and the tokens it did not read from cache', () => {
  const report = createAgentReport([model('default'), effort('default')])
  report.read({ sessionUpdate: 'usage_update', size: 200_000, used: 1 })
  report.read({ sessionUpdate: 'usage_update', size: 200_000, used: 15_000 })

  expect(
    report.finish({
      stopReason: 'end_turn',
      usage: { cachedReadTokens: 14_000, totalTokens: 15_200 },
    })
  ).toEqual({
    context: 15_000,
    contextWindow: 200_000,
    effort: undefined,
    model: 'Opus 5.5',
    tokens: 1200,
  })
})

test('a model and effort switched mid-session are the ones reported', () => {
  const report = createAgentReport([model('default')])
  report.read({
    configOptions: [model('sonnet'), effort('high')],
    sessionUpdate: 'config_option_update',
  })

  expect(report.finish({ stopReason: 'end_turn' })).toMatchObject({
    effort: 'High',
    model: 'Sonnet 5.5',
  })
})

test('an agent that says nothing about itself reports nothing', () => {
  expect(
    JSON.stringify(createAgentReport(null).finish({ stopReason: 'end_turn' }))
  ).toBe('{}')
})
