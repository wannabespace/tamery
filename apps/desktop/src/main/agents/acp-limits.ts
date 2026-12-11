import { AGENT_PRESETS } from '@tamery/shared/ai/provider'
import { objectEntries } from '@tamery/shared/utils'
import { Duration, Option, Schema } from 'effect'

import { createPrivateStore } from '../keys/private-store'
import type { AcpAgent } from './acp-agents'

export interface AgentLimit {
  label: string
  resetsAt: number | null
  used: number
}

interface StoredLimit extends AgentLimit {
  until: number
}

interface LimitSource {
  command: string
  read: (line: string, now: number) => AgentLimit | null
}

const UNKNOWN_RESET_MS = Duration.toMillis('5 hours')
const DAY_MS = Duration.toMillis('1 day')

// WARN(contract): Kept on disk so limits show after a restart, before the agent is asked again. `limits` held another shape, so this key is a new one.
const store = createPrivateStore<{ byAgent: Record<string, StoredLimit[]> }>({
  defaults: { byAgent: {} },
  name: 'acp-limits',
})

const getStored = (agentId: string) =>
  (store.get('byAgent')[agentId] ?? []).filter(
    ({ until }) => until > Date.now()
  )

const setStored = (agentId: string, limits: StoredLimit[]) =>
  store.set('byAgent', { ...store.get('byAgent'), [agentId]: limits })

export const agentLimits = {
  clear: () => store.clear(),
  forget: (agentId: string) => setStored(agentId, []),
  get: (agentId: string): AgentLimit[] =>
    getStored(agentId).map(({ label, resetsAt, used }) => ({
      label,
      resetsAt,
      used,
    })),
  // WARN(contract): A usage update carries only some windows; replacing the stored ones would drop the rest.
  save: (agentId: string, limits: AgentLimit[]) => {
    const merged = new Map(
      getStored(agentId).map((limit) => [limit.label, limit])
    )
    for (const limit of limits) {
      merged.set(limit.label, {
        ...limit,
        until: limit.resetsAt ?? Date.now() + UNKNOWN_RESET_MS,
      })
    }
    setStored(agentId, [...merged.values()])
  },
}

const UsageWindow = Schema.Struct({
  // WARN(engine): Seconds a `Date` can hold, or formatting the reset throws a RangeError in the window.
  resetsAt: Schema.Finite.check(
    Schema.isBetween({ maximum: 8.64e12, minimum: 0 })
  ),
  utilization: Schema.Finite,
})

// WARN(contract): ACP has no plan limits: only Claude Code's adapter sends them, in a usage update's `_meta` during a turn.
const readUsage = Schema.decodeUnknownOption(
  Schema.Struct({
    '_claude/rateLimit': Schema.Struct({
      unifiedWindows: Schema.Struct({
        five_hour: Schema.optionalKey(UsageWindow),
        seven_day: Schema.optionalKey(UsageWindow),
        seven_day_opus: Schema.optionalKey(UsageWindow),
        seven_day_sonnet: Schema.optionalKey(UsageWindow),
      }),
    }),
  })
)

const toPercent = (used: number) => Math.min(Math.max(used, 0), 100)

// WARN(sync): The labels `SOURCES` reads off Claude Code's own usage, or one limit shows twice.
const WINDOW_LABELS = {
  five_hour: '5-hour limit',
  seven_day: 'Weekly limit',
  seven_day_opus: 'Weekly Opus limit',
  seven_day_sonnet: 'Weekly Sonnet limit',
} as const

export const saveUsageLimits = (agentId: string, meta: unknown) => {
  const usage = Option.getOrNull(readUsage(meta))
  if (!usage) {
    return
  }
  agentLimits.save(
    agentId,
    objectEntries(usage['_claude/rateLimit'].unifiedWindows).flatMap(
      ([key, window]) =>
        window
          ? {
              label: WINDOW_LABELS[key],
              resetsAt: window.resetsAt * 1000,
              used: toPercent(window.utilization * 100),
            }
          : []
    )
  )
}

const CLOCK = /\d{1,2}:\d{2}(?:\s[AP]M)?/u
const DAY = /\p{L}{3} \d{1,2}|\d{1,2} \p{L}{3}/u

// WARN(contract): Printed in this computer's time zone with no year, and a bare time is today's; one in another language parses to nothing.
const parseReset = (text: string, now: number) => {
  const time = text.match(CLOCK)?.[0].replaceAll(/\s/gu, ' ') ?? '00:00'
  const day = text.match(DAY)?.[0]
  const today = new Date(now)
  const days = day
    ? [0, 1].map((years) => `${day} ${today.getFullYear() + years}`)
    : [today.toDateString()]
  return (
    days
      .map((date) => Date.parse(`${date} ${time}`))
      .find((at) => at > now - DAY_MS) ?? null
  )
}

const CLAUDE_LIMIT =
  /^\*\*(?<label>.+)\*\* — \*\*(?<used>[\d.]+)%\*\*(?: · Resets (?<resets>.+))?$/u
const CODEX_LIMIT =
  /^\*\*(?:codex )?(?:individual )?(?<label>[^*]+):\*\* (?<left>-?\d+)% left(?: \((?:.*resets )?(?<resets>[^)]+)\))?$/u

const getClaudeLabel = (label: string) => {
  const model = label.match(/^Weekly · (?<model>.+)$/u)?.groups?.model
  if (!model) {
    return label
  }
  return model === 'all models' ? 'Weekly limit' : `Weekly ${model} limit`
}

const UNITS: Record<string, string> = { d: 'day', h: 'hour', m: 'minute' }

const getCodexLabel = (label: string) =>
  label
    .replace(
      /(?<count>\d+)(?<unit>[dhm]) /u,
      (_, count: string, unit: string) => `${count}-${UNITS[unit]} `
    )
    .replace(/^\p{Ll}/u, (letter) => letter.toUpperCase())

// WARN(contract): Text the adapters in `AGENT_PRESETS`, by id, print and answer themselves; to another version the command may be a prompt the user pays for.
const SOURCES: Record<string, LimitSource | undefined> = {
  'claude-code': {
    command: '/usage',
    read: (line, now) => {
      const { label, resets, used } = line.match(CLAUDE_LIMIT)?.groups ?? {}
      return label
        ? {
            label: getClaudeLabel(label.replaceAll('\\', '')),
            resetsAt: resets ? parseReset(resets, now) : null,
            used: toPercent(Number(used)),
          }
        : null
    },
  },
  codex: {
    command: '/status',
    read: (line, now) => {
      const { label, left, resets } = line.match(CODEX_LIMIT)?.groups ?? {}
      return label
        ? {
            label: getCodexLabel(label),
            resetsAt: resets ? parseReset(resets, now) : null,
            used: toPercent(100 - Number(left)),
          }
        : null
    },
  },
}

export const getLimitSource = ({
  args,
  command,
}: Pick<AcpAgent, 'args' | 'command'>) => {
  const saved = [command, ...args].join(' ')
  const preset = AGENT_PRESETS.find((item) => item.command === saved)
  const source = preset && SOURCES[preset.id]
  return source
    ? {
        command: source.command,
        read: (answer: string, now: number) =>
          answer
            .split('\n')
            .flatMap((line) => source.read(line.trim(), now) ?? []),
      }
    : null
}
