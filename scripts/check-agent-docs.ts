import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const BUDGETS: Record<string, number> = {
  '.agents/rules/api.md': 2100,
  '.agents/rules/architecture.md': 18_100,
  '.agents/rules/chat.md': 9100,
  '.agents/rules/code-style.md': 5900,
  '.agents/rules/dialects.md': 10_500,
  '.agents/rules/documentation.md': 1100,
  '.agents/rules/domain.md': 3500,
  '.agents/rules/effect.md': 3200,
  '.agents/rules/monorepo.md': 6000,
  '.agents/rules/security.md': 17_500,
  '.agents/skills/electron-drive/SKILL.md': 3700,
  '.agents/skills/tamery-ui/SKILL.md': 3600,
  '.agents/skills/tamery-ui/colors.md': 4100,
  '.agents/skills/tamery-ui/gotchas.md': 14_900,
  '.agents/skills/tamery-ui/motion.md': 6100,
  '.agents/skills/tamery-ui/patterns.md': 23_000,
  '.agents/skills/tamery-ui/typography.md': 1600,
  '.agents/skills/thermo-nuclear-code-quality-review/SKILL.md': 4100,
  'AGENTS.md': 4600,
  'docs/AGENTS.md': 1100,
}

const AGENTS_MD_HARD_CAP = 5000

const LINK = /\]\((?<target>[^)\s]+)\)/gu
const CROSS_REFERENCE =
  /`?\(?(?<file>[\w./-]+\.md)`?\)?[^\S\n]*→[^\S\n]*(?<name>[^.,;:()\n]+)/gu
const SKILL = /`(?<skill>[\w-]+)` skill\b/gu
const NAME = /^#{1,6}\s+(?<name>.+)$|\*\*(?<bold>.+?)\*\*/gmu

const root = path.join(import.meta.dirname, '..')

const docs = [
  'AGENTS.md',
  'docs/AGENTS.md',
  ...[...new Bun.Glob('**/*.md').scanSync(path.join(root, '.agents'))].map(
    (file) => `.agents/${file}`
  ),
]

const exists = (file: string) => existsSync(path.join(root, file))

const read = (file: string) => readFileSync(path.join(root, file), 'utf-8')

const normalize = (name: string) => name.replaceAll('`', '').trim()

const hasName = (file: string, name: string) =>
  [...read(file).matchAll(NAME)].some(([, heading, bold]) => {
    const known = normalize(heading ?? bold ?? '')
    return known === name || known.startsWith(`${name} `)
  })

const resolveDoc = (doc: string, file: string) =>
  [path.dirname(doc), '.agents/rules', '.']
    .map((dir) => path.join(dir, file))
    .find(exists)

const linkProblems = (doc: string, text: string) =>
  [...text.matchAll(LINK)]
    .filter(([, target = '']) => {
      const [file] = target.split('#')
      return (
        file &&
        !/^[a-z]+:/u.test(file) &&
        !exists(path.join(path.dirname(doc), file))
      )
    })
    .map(([, target]) => `link ${target} does not resolve`)

const crossReferenceProblems = (doc: string, text: string) =>
  [...text.matchAll(CROSS_REFERENCE)].flatMap(([, file = '', rawName = '']) => {
    const name = normalize(rawName)
    const target = resolveDoc(doc, file)
    if (!target) {
      return [`${file} → ${name}: no such file`]
    }
    return hasName(target, name)
      ? []
      : [`${file} → ${name}: no such heading or bold term`]
  })

const skillProblems = (text: string) =>
  [...text.matchAll(SKILL)]
    .filter(([, skill = '']) => !exists(`.agents/skills/${skill}`))
    .map(([, skill]) => `skill ${skill} is not in .agents/skills`)

const budgetProblems = (doc: string) => {
  const budget = BUDGETS[doc]
  if (budget === undefined) {
    return ['no byte budget in scripts/check-agent-docs.ts']
  }
  const limit =
    doc === 'AGENTS.md' ? Math.min(budget, AGENTS_MD_HARD_CAP) : budget
  const { size } = statSync(path.join(root, doc))
  return size > limit ? [`${size} bytes, over its ${limit}-byte budget`] : []
}

const problems = docs.flatMap((doc) => {
  const text = read(doc)
  return [
    ...linkProblems(doc, text),
    ...crossReferenceProblems(doc, text),
    ...skillProblems(text),
    ...budgetProblems(doc),
  ].map((problem) => `${doc}: ${problem}`)
})

if (problems.length > 0) {
  process.stderr.write(`${problems.join('\n')}\n`)
  process.exitCode = 1
}
