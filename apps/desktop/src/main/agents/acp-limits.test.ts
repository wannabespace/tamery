import { beforeEach, expect, mock, setSystemTime, test } from 'bun:test'

import { AGENT_PRESETS } from '@tamery/shared/ai/provider'

let stored: Record<string, unknown> = {}

mock.module('../keys/private-store', () => ({
  createPrivateStore: ({
    defaults,
  }: {
    defaults: Record<string, unknown>
  }) => ({
    clear: () => {
      stored = {}
    },
    get: (key: string) => stored[key] ?? defaults[key],
    set: (key: string, value: unknown) => {
      stored[key] = value
    },
  }),
}))

const { agentLimits, getLimitSource, saveUsageLimits } =
  await import('./acp-limits')

const now = new Date(2026, 11, 10, 21, 0).getTime()

const getPreset = (id: string) => {
  const [command = '', ...args] =
    AGENT_PRESETS.find((preset) => preset.id === id)?.command.split(' ') ?? []
  return { args, command }
}

const at = (month: number, day: number, hours = 0, minutes = 0, year = 2026) =>
  new Date(year, month - 1, day, hours, minutes).getTime()

beforeEach(() => {
  stored = {}
  setSystemTime(now)
})

test("Claude Code's limits come from its usage, whatever else it prints", () => {
  expect(
    getLimitSource(getPreset('claude-code'))?.read(
      [
        '## Usage',
        '> Claude max subscription usage',
        '**5-hour limit** — **7.5%**',
        '`█░░░`',
        '**Weekly · all models** — **26%** · Resets Dec 15, 8:00 AM GMT+2',
        '**Weekly · Fable** — **0%** · Resets Jan 2, 11:30 PM GMT+2',
        '**Last 24h** · 261 requests · 9 sessions',
        '- **89%** Start fresh when you switch tasks',
      ].join('\n'),
      now
    )
  ).toEqual([
    { label: '5-hour limit', resetsAt: null, used: 7.5 },
    { label: 'Weekly limit', resetsAt: at(12, 15, 8), used: 26 },
    { label: 'Weekly Fable limit', resetsAt: at(1, 2, 23, 30, 2027), used: 0 },
  ])
})

test("Codex's limits come from its status, which tells what is left", () => {
  expect(
    getLimitSource(getPreset('codex'))?.read(
      [
        '**Model:** gpt-6.2',
        '**Account:** ChatGPT plus (me@example.com)',
        '**Context window:** 12% used (24.0K used / 200.0K)',
        '**codex 5h limit:** 88% left (resets 23:12)',
        '**codex Weekly limit:** -2% left (resets 09:00 on 15 Dec)',
        '**codex individual spend limit:** 60% left (20 of 50 credits used; resets Jan 1)',
        '**GPT-6.2 Sol 30m limit:** 10% left (resets 09:00 on 15 груд.)',
      ].join('  \n'),
      now
    )
  ).toEqual([
    { label: '5-hour limit', resetsAt: at(12, 10, 23, 12), used: 12 },
    { label: 'Weekly limit', resetsAt: at(12, 15, 9), used: 100 },
    { label: 'Spend limit', resetsAt: at(1, 1, 0, 0, 2027), used: 40 },
    { label: 'GPT-6.2 Sol 30-minute limit', resetsAt: null, used: 90 },
  ])
})

test('an answer with no limit in it reads as none', () => {
  expect(
    getLimitSource(getPreset('codex'))?.read(
      '**Limits:** data not available yet',
      now
    )
  ).toEqual([])
})

test('only an agent started exactly as a preset is asked for its limits', () => {
  const claude = getPreset('claude-code')

  expect(getLimitSource(claude)?.command).toBe('/usage')
  expect(getLimitSource(getPreset('codex'))?.command).toBe('/status')
  for (const agent of [
    getPreset('gemini-cli'),
    getPreset('grok-build'),
    { args: [], command: 'codex-acp' },
    { args: ['@zed-industries/claude-code-acp'], command: 'npx' },
    { ...claude, args: ['@agentclientprotocol/claude-agent-acp@0.1.0'] },
    { ...claude, args: [...claude.args, '--verbose'] },
  ]) {
    expect(getLimitSource(agent)).toBeNull()
  }
})

test('both readers write the same limit, the last one wins', () => {
  saveUsageLimits('a', {
    '_claude/rateLimit': {
      unifiedWindows: {
        five_hour: { resetsAt: at(12, 10, 23) / 1000, utilization: 1 },
        seven_day: { resetsAt: at(12, 15) / 1000, utilization: 0.25 },
      },
    },
  })
  saveUsageLimits('a', { other: true })
  agentLimits.save('a', [
    { label: '5-hour limit', resetsAt: at(12, 10, 23), used: 3 },
  ])

  expect(agentLimits.get('a')).toEqual([
    { label: '5-hour limit', resetsAt: at(12, 10, 23), used: 3 },
    { label: 'Weekly limit', resetsAt: at(12, 15), used: 25 },
  ])
  expect(agentLimits.get('b')).toEqual([])
})

test('a limit past its reset is gone, and one with no known reset does not stay', () => {
  agentLimits.save('a', [
    { label: '5-hour limit', resetsAt: at(12, 10, 23), used: 100 },
    { label: 'Weekly limit', resetsAt: at(12, 15), used: 40 },
    { label: 'Spend limit', resetsAt: null, used: 100 },
  ])

  setSystemTime(at(12, 10, 23, 1))
  expect(agentLimits.get('a').map(({ label }) => label)).toEqual([
    'Weekly limit',
    'Spend limit',
  ])
  setSystemTime(at(12, 11, 4))
  expect(agentLimits.get('a').map(({ label }) => label)).toEqual([
    'Weekly limit',
  ])
})

test('limits an older version stored are ignored, and an agent is forgotten alone', () => {
  stored = {
    limits: { a: { five_hour: { resetsAt: 1, utilization: 1 } } },
  }
  expect(agentLimits.get('a')).toEqual([])

  const limit = { label: 'Weekly limit', resetsAt: at(12, 15), used: 40 }
  agentLimits.save('a', [limit])
  agentLimits.save('b', [limit])
  agentLimits.forget('a')
  expect(agentLimits.get('a')).toEqual([])
  expect(agentLimits.get('b')).toEqual([limit])
})
