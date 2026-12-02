import { expect, it } from 'bun:test'

import { modelGroups } from './model-sort'

const model = (
  id: string,
  {
    capability = null,
    cheap = false,
    created = null,
    price = null,
    provider = 'Anthropic',
    tier = 'balanced',
  }: Partial<Omit<Parameters<typeof modelGroups>[0][number], 'id'>> = {}
) => ({ capability, cheap, created, id, price, provider, tier })

const models = [
  model('opus', {
    capability: 160,
    created: 300,
    price: { input: 5, output: 25 },
    tier: 'flagship',
  }),
  model('sol', {
    capability: 165,
    created: 200,
    price: { input: 2, output: 10 },
    provider: 'OpenAI',
  }),
  model('flash', {
    cheap: true,
    created: 400,
    price: { input: 0.1, output: 0.4 },
    provider: 'Z.ai',
    tier: 'fast',
  }),
  model('terra', { price: { input: 1, output: 11 }, provider: 'OpenAI' }),
  model('haiku', { created: 100, tier: 'fast' }),
]

const order = (sort: Parameters<typeof modelGroups>[1]) =>
  modelGroups(models, sort).map(({ key, list }) => [
    key,
    list.map(({ id }) => id),
  ])

it('puts low cost first, then each company in list order', () => {
  expect(order('company')).toEqual([
    ['cheap', ['flash']],
    ['Anthropic', ['opus', 'haiku']],
    ['OpenAI', ['sol', 'terra']],
  ])
})

it('ranks scored models highest first, then unscored ones by tier in list order', () => {
  expect(order('strongest')).toEqual([
    ['strongest', ['sol', 'opus', 'terra', 'flash', 'haiku']],
  ])
})

it('sorts by input plus output price, ties in list order and unknown prices last', () => {
  expect(order('price')).toEqual([
    ['price', ['flash', 'sol', 'terra', 'opus', 'haiku']],
  ])
})

it('sorts newest first with an unknown release date last', () => {
  expect(order('newest')).toEqual([
    ['newest', ['flash', 'opus', 'sol', 'haiku', 'terra']],
  ])
})
