import type { AppUIMessage } from '@tamery/ai/message'

export const escapeRegExp = (text: string) =>
  text.replaceAll(/[$()*+.?[\\\]^{|}]/gu, '\\$&')

export const mentionedIn = (text: string, label: string) =>
  new RegExp(`(?:^|\\s)${escapeRegExp(label)}(?=$|[\\s.,;:!?)])`, 'u').test(
    text
  )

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
