import type { AppUIMessage } from '@tamery/ai/message'

const escapeRegExp = (text: string) =>
  text.replaceAll(/[$()*+.?[\\\]^{|}]/gu, '\\$&')

const mentionPattern = (labels: string[]) =>
  new RegExp(
    `(?<=^|\\s)(${labels.map(escapeRegExp).join('|')})(?=$|[\\s.,;:!?)])`,
    'u'
  )

export const mentionedIn = (text: string, label: string) =>
  text.includes(label) && mentionPattern([label]).test(text)

export const splitMentions = (text: string, labels: string[]) => {
  const sorted = [...new Set(labels)].toSorted((a, b) => b.length - a.length)
  if (sorted.length === 0) {
    return [{ isMention: false, text }]
  }
  return text
    .split(mentionPattern(sorted))
    .map((part, index) => ({ isMention: index % 2 === 1, text: part }))
    .filter((part) => part.text)
}

export const getLabels = (part: AppUIMessage['parts'][number]) => {
  switch (part.type) {
    case 'data-chat': {
      return [`@${part.data.title}`]
    }
    case 'data-connection': {
      return [`@${part.data.name}/${part.data.resource}`, `@${part.data.name}`]
    }
    case 'data-skill': {
      return [`/skill:${part.data.name}`]
    }
    case 'data-table': {
      return [`@${part.data.table}`]
    }
    default: {
      return null
    }
  }
}

export const getKeptParts = (parts: AppUIMessage['parts'], text: string) =>
  parts.filter((part) => {
    const labels = getLabels(part)
    return labels
      ? labels.some((label) => mentionedIn(text, label))
      : part.type !== 'text'
  })

// WARN(contract): Two things can share a label (`@orders` in two schemas), so a fresh pick replaces the old part under its label.
export const withoutRepicked = (
  kept: AppUIMessage['parts'],
  added: AppUIMessage['parts']
) => {
  const picked = new Set(added.flatMap((part) => getLabels(part) ?? []))
  return kept.filter((part) => {
    const [label] = getLabels(part) ?? []
    return !label || !picked.has(label)
  })
}
