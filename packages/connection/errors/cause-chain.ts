export const getCauseChain = (error: unknown) => {
  const chain: object[] = []
  const queue: unknown[] = [error]
  for (const item of queue) {
    if (typeof item === 'object' && item !== null && !chain.includes(item)) {
      chain.push(item)
      queue.push(
        Reflect.get(item, 'cause'),
        Reflect.get(item, 'originalError'),
        ...(item instanceof AggregateError ? item.errors : [])
      )
    }
  }
  return chain
}

export const getFieldValues = (chain: object[], key: string): unknown[] =>
  chain.map((item) => Reflect.get(item, key))

export const isString = (value: unknown): value is string =>
  typeof value === 'string'

export const isCodeOf =
  <T extends object>(table: T) =>
  (value: unknown): value is Extract<keyof T, string> =>
    isString(value) && Object.hasOwn(table, value)

export const findCodeOfNumber = <T extends Record<string, unknown>>(
  table: T,
  values: unknown[]
) => {
  const numbers = new Set(
    values.filter((value) => value !== null && value !== undefined).map(Number)
  )
  return (
    Object.keys(table)
      .filter(isCodeOf(table))
      .find((code) => numbers.has(Number(table[code]))) ?? null
  )
}
