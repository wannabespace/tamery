export interface SafeEntry {
  name: string
  value: string
}

export const SAFE_ENTRY_NAME = /^[\p{L}\p{N}_-]{1,64}$/u
// WARN(contract): Everything the model reads from the user's chats loses each value, so a short one would rewrite unrelated text.
export const SAFE_VALUE_LENGTH = { max: 1000, min: 8 }

const PLACEHOLDER = /(?<quote>['"]?)\{\{safe:(?<name>[^{}]+)\}\}\k<quote>/gu

const redactText = (text: string, entries: SafeEntry[]) => {
  let redacted = text
  for (const { name, value } of entries) {
    redacted = redacted.replaceAll(value, `[safe:${name}]`)
  }
  return redacted
}

const redactValue = (value: unknown, entries: SafeEntry[]): unknown => {
  if (typeof value === 'string') {
    return redactText(value, entries)
  }
  if (typeof value === 'number' || typeof value === 'bigint') {
    const text = String(value)
    const redacted = redactText(text, entries)
    return redacted === text ? value : redacted
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, entries))
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        redactText(key, entries),
        redactValue(item, entries),
      ])
    )
  }
  return value
}

export const safeStorage = {
  fill: (
    statement: string,
    entries: readonly SafeEntry[],
    toLiteral: (value: string) => string
  ) =>
    statement.replaceAll(PLACEHOLDER, (_match, _quote, name: string) => {
      const entry = entries.find((item) => item.name === name)
      if (!entry) {
        throw new Error(
          `No safe storage entry is named "${name}". The user adds entries in Settings → Safe storage.`
        )
      }
      return toLiteral(entry.value)
    }),
  names: (statement: string) => [
    ...new Set(
      [...statement.matchAll(PLACEHOLDER)].flatMap(
        ({ groups }) => groups?.name ?? []
      )
    ),
  ],
  // WARN(sync): The escapes `safeEntries.hidden` (apps/app) gives the driver: a stored error may quote a value in any of them.
  literalForms: (entries: SafeEntry[]) =>
    entries.flatMap((entry) => {
      const doubled = entry.value.replaceAll("'", "''")
      const forms = new Set([
        entry.value,
        doubled,
        doubled.replaceAll('\\', '\\\\'),
        JSON.stringify(entry.value).slice(1, -1),
      ])
      return [...forms].map((value) => ({ name: entry.name, value }))
    }),
  // WARN(contract): Same shape, except a number holding a value comes back as text; longest value first, so a value holding a shorter one goes whole.
  redact: <T>(value: T, entries: SafeEntry[]): T =>
    entries.length === 0
      ? value
      : (redactValue(
          value,
          entries.toSorted((a, b) => b.value.length - a.value.length)
        ) as T),
}
