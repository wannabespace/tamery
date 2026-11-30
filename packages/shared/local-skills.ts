import { glob, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'

import { Effect, Result } from 'effect'
import { Yaml } from 'effect/encoding'
import { z } from 'zod'

export interface LocalSkill {
  description: string | null
  instructions: string
  kind: 'command' | 'skill'
  name: string
  path: string
  source: 'Agents' | 'Claude' | 'Codex'
}

const SOURCES = [
  { kind: 'skill', pattern: '.claude/skills/*/SKILL.md', source: 'Claude' },
  { kind: 'command', pattern: '.claude/commands/*.md', source: 'Claude' },
  { kind: 'skill', pattern: '.agents/skills/*/SKILL.md', source: 'Agents' },
  { kind: 'skill', pattern: '.codex/skills/*/SKILL.md', source: 'Codex' },
] as const

const MAX_SKILL_BYTES = 32 * 1024

const FRONTMATTER = /^---\r?\n(?<head>[\s\S]*?)\r?\n---\r?\n?(?<body>[\s\S]*)$/u

// WARN: Effect's Yaml keeps a tag in the value (`!!str x`) and applies an unquoted top-level `<<` merge key: tagged values are refused and `<<` is quoted into an ordinary key.
const untagged = z.string().refine((value) => !value.startsWith('!'))

const MERGE_KEY = /^<<(?=[ \t]*:)/gmu

const frontmatterSchema = z.object({
  description: untagged.optional(),
  name: untagged.optional(),
})

const readSkill = async (
  file: string,
  { kind, source }: (typeof SOURCES)[number]
): Promise<LocalSkill | null> => {
  const { size } = await stat(file)
  if (size > MAX_SKILL_BYTES) {
    return null
  }
  const text = await readFile(file, 'utf-8')
  const match = FRONTMATTER.exec(text)
  const frontmatter = frontmatterSchema.safeParse(
    Result.try(() =>
      Yaml.parse((match?.groups?.head ?? '').replaceAll(MERGE_KEY, '"<<"'))
    ).pipe(Result.getOrNull)
  )
  const { description, name } = frontmatter.success ? frontmatter.data : {}
  return {
    description: description?.trim() || null,
    instructions: (match?.groups?.body ?? text).trim(),
    kind,
    name:
      name?.trim() ||
      (kind === 'skill'
        ? path.basename(path.dirname(file))
        : path.basename(file, '.md')),
    path: file,
    source,
  }
}

export const localSkills = {
  list: async () => {
    const found = await Promise.all(
      SOURCES.map(async (source) => {
        const files = await Array.fromAsync(
          glob(path.join(homedir(), source.pattern))
        )
        return Promise.all(
          files.map((file) =>
            Effect.runPromise(
              Effect.tryPromise(() => readSkill(file, source)).pipe(
                Effect.orElseSucceed(() => null)
              )
            )
          )
        )
      })
    )
    const byName = new Map<string, LocalSkill>()
    for (const skill of found.flat()) {
      if (skill?.instructions && !byName.has(skill.name)) {
        byName.set(skill.name, skill)
      }
    }
    return [...byName.values()].toSorted((a, b) => a.name.localeCompare(b.name))
  },
}
