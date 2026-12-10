export interface DatabaseChoice {
  label: string
  name: string | null
}

export const getDatabaseChoices = (
  resources: readonly { name: string | null }[],
  defaultName: string | null
): DatabaseChoice[] => [
  ...new Map(
    resources.map(({ name }) => {
      const resolved = name ?? defaultName
      return [resolved, { label: resolved ?? 'Default', name: resolved }]
    })
  ).values(),
]
