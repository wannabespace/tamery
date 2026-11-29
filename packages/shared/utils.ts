import { Result } from 'better-result'

export const sleep = (ms: number, signal?: AbortSignal) =>
  // oxlint-disable-next-line promise/avoid-new -- timer-based delay requires Promise constructor
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(timer)
      // oxlint-disable-next-line promise/no-multiple-resolved
      resolve()
    })
  })

export const pick = <T extends object, K extends keyof T>(
  obj: T,
  keys: K[]
): Pick<T, K> => {
  const result = {} as Pick<T, K>
  for (const key of keys) {
    if (key in obj) {
      result[key] = obj[key]
    }
  }
  return result
}

export const omit = <T extends object, K extends keyof T>(
  obj: T,
  keys: K[]
): Omit<T, K> =>
  Object.fromEntries(
    Object.entries(obj).filter(([key]) => !keys.includes(key as K))
  ) as Omit<T, K>

// oxlint-disable-next-line eslint/no-empty-function
export const noop = () => {}

export const objectEntries = Object.entries as <T extends object>(
  obj: T
) => [keyof T, T[keyof T]][]

export type Prettify<T> = {
  [K in keyof T]: T[K]
} extends infer O
  ? { [K in keyof O]: O[K] }
  : never

export type Satisfies<T, U extends T> = U

export type MaybePromise<T> = T | Promise<T>

export type MaybeArray<T> = T | T[]

// oxlint-disable-next-line ts/no-explicit-any
export type AnyFunction = (...args: any[]) => any

export const toError = (cause: unknown) =>
  cause instanceof Error ? cause : new Error(String(cause))

export const silently = async (fn: () => MaybePromise<unknown>) => {
  try {
    await fn()
    // oxlint-disable-next-line no-empty -- silently swallows every failure on purpose
  } catch {}
}

export const pseudoRandom = (seed: number) =>
  Math.abs(Math.sin(seed * 127.1 + 311.7)) % 1

export const uppercaseFirst = (string: string) =>
  string.charAt(0).toUpperCase() + string.slice(1)

export const sameList = (left: string[], right: string[]) =>
  left.length === right.length &&
  left.every((item, index) => item === right[index])

// oxlint-disable-next-line tamery/no-comments
// Key order decides the result, so both sides have to come from one builder.
export const sameShape = (left: object, right: object) =>
  JSON.stringify(left) === JSON.stringify(right)

export const pushUnique = (
  values: string[],
  value: string | null | undefined
) => {
  if (value && !values.includes(value)) {
    values.push(value)
  }
}

export const matchesSearch = (
  search: string | undefined,
  ...fields: (string | null | undefined)[]
) => {
  const query = search?.trim().toLowerCase() ?? ''

  return (
    query.length === 0 ||
    fields.some((field) => field?.toLowerCase().includes(query))
  )
}

export const tryParseJson = <T>(json: string): T | null => {
  try {
    return JSON.parse(json) as T
  } catch {
    return null
  }
}

const JSON_PREVIEW_LIMIT = 20_000

export const previewJson = (value: unknown) => {
  const json = JSON.stringify(value, null, 2)

  return json.length > JSON_PREVIEW_LIMIT
    ? `${json.slice(0, JSON_PREVIEW_LIMIT)}\n…`
    : json
}

export const handleAggregateError = <T extends AnyFunction>(fn: T): T =>
  (async (...args: Parameters<T>) => {
    try {
      return await fn(...args)
    } catch (error) {
      if (error instanceof AggregateError && error.errors.length > 0) {
        throw error.errors[0]
      }
      throw error
    }
  }) as T

export const decodeURIComponentOrRaw = (component: string) =>
  Result.try(() => decodeURIComponent(component)).unwrapOr(component)

export const lowercaseKeys = (searchParams: URLSearchParams) =>
  new URLSearchParams(
    Array.from(searchParams, ([key, value]) => [key.toLowerCase(), value])
  )
