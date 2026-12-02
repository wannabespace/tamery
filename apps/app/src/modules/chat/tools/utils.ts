export const getOwnField = (value: unknown, key: string | undefined): unknown =>
  value && typeof value === 'object'
    ? Object.entries(value).find(([name]) => name === key)?.[1]
    : null
