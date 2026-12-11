import { Array as Arr, Order } from 'effect'

interface Trigger {
  char: '@' | '/'
  query: string
  start: number
}

export interface ResourceTrigger {
  connection: string
  query: string
  start: number
}

export const triggerAt = (text: string, caret: number): Trigger | null => {
  const before = text.slice(0, caret)
  const match = /(?:^|\s)(?<char>[@/])(?<query>[^\s@/]*)$/u.exec(before)
  const char = match?.groups?.char
  const query = match?.groups?.query ?? ''
  if (char !== '@' && char !== '/') {
    return null
  }
  if (char === '/' && before.trimStart() !== `/${query}`) {
    return null
  }
  return { char, query, start: caret - query.length - 1 }
}

export const chatTriggerAt = (
  text: string,
  caret: number,
  titles: string[],
  picked: string[]
): Trigger | null => {
  const query = /(?:^|\s)@(?<query>[^@\n]*)$/u.exec(text.slice(0, caret))
    ?.groups?.query
  return query &&
    !picked.some((label) => `@${query}`.startsWith(`${label} `)) &&
    titles.some((title) => title.toLowerCase().includes(query.toLowerCase()))
    ? { char: '@', query, start: caret - query.length - 1 }
    : null
}

export const resourceTriggerAt = (
  text: string,
  caret: number,
  connections: { name: string; resources: (string | null)[] }[],
  labels: string[]
): ResourceTrigger | null => {
  const before = text.slice(0, caret).toLowerCase()
  const found = connections.flatMap(({ name, resources }) => {
    const prefix = `@${name.toLowerCase()}/`
    const start = before.lastIndexOf(prefix)
    const query = text.slice(start + prefix.length, caret)
    const isLabel = labels.some(
      (label) =>
        text.startsWith(label, start) &&
        caret <= start + label.length + 1 &&
        /^(?:\s|$)/u.test(text.slice(start + label.length))
    )
    return start !== -1 &&
      /(?:^|\s)$/u.test(before.slice(0, start)) &&
      !isLabel &&
      (!/\s/u.test(query) ||
        resources.some((resource) =>
          resource?.toLowerCase().includes(query.toLowerCase())
        ))
      ? [{ connection: name, query, start }]
      : []
  })
  return Arr.match(found, {
    onEmpty: () => null,
    onNonEmpty: (all) =>
      Arr.max(
        all,
        Order.combine(
          Order.mapInput(
            Order.Number,
            ({ connection }: ResourceTrigger) => connection.length
          ),
          Order.mapInput(Order.Number, ({ start }) => start)
        )
      ),
  })
}

export const getExpanded = <Row extends { connectionId: string; name: string }>(
  groups: Arr.NonEmptyReadonlyArray<Row>[],
  trigger: ResourceTrigger | null,
  expandedId: string | null
) => {
  const named = groups.filter(
    ([row]) => row.name.toLowerCase() === trigger?.connection.toLowerCase()
  )
  const pinned = named.filter(([row]) => row.connectionId === expandedId)
  const shown = pinned.length > 0 ? pinned : named
  return trigger && Arr.isReadonlyArrayNonEmpty(shown)
    ? { groups: shown, trigger }
    : null
}

export const tokenEnd = (text: string, caret: number) =>
  caret + (/^\S*/u.exec(text.slice(caret))?.[0].length ?? 0)

export const isCollapseKey = (
  key: string,
  text: string,
  caret: number,
  trigger: ResourceTrigger
) => key === 'ArrowLeft' && !trigger.query && tokenEnd(text, caret) === caret

export const replaceText = (
  text: string,
  start: number,
  end: number,
  replacement: string
) => ({
  caret: start + replacement.length,
  text: `${text.slice(0, start)}${replacement}${text.slice(end)}`,
})

export const collapseTrigger = (
  text: string,
  caret: number,
  { connection, start }: ResourceTrigger
) => ({
  caret: caret - connection.length - 1,
  text: replaceText(text, start, start + connection.length + 2, '@').text,
})
