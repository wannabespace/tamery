import type { ChatModelTier } from '@tamery/ai/models/settings'

export const CHAT_MODEL_SORTS = [
  'company',
  'price',
  'strongest',
  'newest',
] as const

export type ChatModelSort = (typeof CHAT_MODEL_SORTS)[number]

export const SORTS = {
  company: { description: 'Low cost first, then by company', label: 'Company' },
  price: { description: 'Cheapest first', label: 'Price' },
  strongest: { description: 'Most capable first', label: 'Strongest' },
  newest: { description: 'Latest releases first', label: 'Newest' },
} satisfies Record<ChatModelSort, unknown>

const TIERS: ChatModelTier[] = ['flagship', 'balanced', 'fast']

interface SortableModel {
  capability: number | null
  cheap: boolean
  created: number | null
  price: { input: number; output: number } | null
  provider: string
  tier: ChatModelTier
}

const total = ({ price }: SortableModel) =>
  price ? price.input + price.output : Number.POSITIVE_INFINITY

interface ModelGroup<Model> {
  heading: string
  key: string
  list: Model[]
  provider: string | null
}

export const modelGroups = <Model extends SortableModel>(
  models: readonly Model[],
  sort: ChatModelSort
) => {
  const orders: Record<ChatModelSort, () => ModelGroup<Model>[]> = {
    company: () => {
      const priced = models.filter((model) => !model.cheap)
      return [
        {
          heading: 'Low cost',
          key: 'cheap',
          list: models.filter((model) => model.cheap),
          provider: null,
        },
        ...[...new Set(priced.map((model) => model.provider))].map(
          (provider) => ({
            heading: provider,
            key: provider,
            list: priced.filter((model) => model.provider === provider),
            provider,
          })
        ),
      ]
    },
    strongest: () => [
      {
        heading: SORTS.strongest.description,
        key: sort,
        list: models.toSorted(
          (a, b) =>
            (b.capability ?? Number.NEGATIVE_INFINITY) -
              (a.capability ?? Number.NEGATIVE_INFINITY) ||
            TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier)
        ),
        provider: null,
      },
    ],
    newest: () => [
      {
        heading: SORTS.newest.description,
        key: sort,
        list: models.toSorted((a, b) => (b.created ?? 0) - (a.created ?? 0)),
        provider: null,
      },
    ],
    price: () => [
      {
        heading: SORTS.price.description,
        key: sort,
        list: models.toSorted((a, b) => total(a) - total(b)),
        provider: null,
      },
    ],
  }
  return orders[sort]()
}
