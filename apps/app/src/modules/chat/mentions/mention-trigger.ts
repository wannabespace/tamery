interface Trigger {
  char: '@' | '/'
  connection?: string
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
  connections: string[]
): Trigger | null => {
  const before = text.slice(0, caret)
  for (const connection of connections) {
    const prefix = `@${connection}/`
    const start = before.lastIndexOf(prefix)
    const query = before.slice(start + prefix.length)
    if (
      start !== -1 &&
      /(?:^|\s)$/u.test(before.slice(0, start)) &&
      !/\s/u.test(query)
    ) {
      return { char: '@', connection, query, start }
    }
  }
  return null
}
