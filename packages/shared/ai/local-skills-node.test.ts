import { afterAll, describe, expect, it, mock } from 'bun:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import * as os from 'node:os'
import path from 'node:path'

const home = await mkdtemp(path.join(os.tmpdir(), 'local-skills-'))
mock.module('node:os', () => ({ ...os, homedir: () => home }))

const { localSkills } = await import('./local-skills-node')

const write = async (file: string, content: string) => {
  await mkdir(path.dirname(path.join(home, file)), { recursive: true })
  await writeFile(path.join(home, file), content)
}

afterAll(() => rm(home, { force: true, recursive: true }))

await write(
  '.claude/skills/pdf/SKILL.md',
  '---\nname: pdf\ndescription: Extract text from PDFs. Use when working with PDF files. # shown in the menu\nlicense: Complete terms in LICENSE.txt\n---\n\n# PDF\n\nRead the file.\n'
)
await write(
  '.claude/skills/notes/SKILL.md',
  '---\nname: release-notes\ndescription: >-\n  Drafts release notes\n  from merged PRs.\nallowed-tools:\n  - Read\n  - Bash(git log:*)\nmetadata:\n  version: 1.0\n  author: "Team: tools"\n---\nDraft them.\n'
)
await write(
  '.claude/commands/commit.md',
  '---\nallowed-tools: Bash(git add:*), Bash(git status:*)\nargument-hint: [message]\ndescription: "Create a git commit: staged changes only"\nmodel: claude-haiku-4-5\ndisable-model-invocation: true\n---\nCommit $ARGUMENTS.\n'
)
await write(
  '.agents/skills/windows/SKILL.md',
  "---\r\nname: crlf\r\ndescription: 'Saved on Windows, it''s fine'\r\n---\r\nBody.\r\n"
)
await write('.agents/skills/plain/SKILL.md', 'No front matter at all.\n')
await write('.agents/skills/empty/SKILL.md', '---\nname: empty\n---\n')
await write(
  '.codex/skills/pdf/SKILL.md',
  '---\nname: pdf\ndescription: Shadowed by the Claude skill.\n---\nIgnored.\n'
)
await write(
  '.codex/skills/unparsable/SKILL.md',
  '---\nname: colon\ndescription: Use when: anything\n---\nStill listed.\n'
)
await write(
  '.codex/skills/numeric/SKILL.md',
  '---\nname: 2024\ndescription: A number is no name\n---\nStill listed.\n'
)
await write(
  '.codex/skills/duplicate/SKILL.md',
  '---\nname: one\nname: two\n---\nStill listed.\n'
)
await write(
  '.codex/skills/backtick/SKILL.md',
  '---\nname: pnpm-helper\ndescription: `pnpm` workspace helper\n---\nRun pnpm.\n'
)
await write(
  '.codex/skills/tagged/SKILL.md',
  '---\nname: !!str tagged-name\ndescription: !!str Shown with its tag\n---\nTagged.\n'
)
await write(
  '.codex/skills/merge/SKILL.md',
  '---\nbase: &base\n  name: merged-name\n  description: From the merge\n<<: *base\n---\nMerged.\n'
)
await mkdir(path.join(home, '.claude/skills/unreadable/SKILL.md'), {
  recursive: true,
})

describe('localSkills', () => {
  it('reads names and descriptions from front matter, falling back to the path, and skips a file it cannot read', async () => {
    const skills = await localSkills.list()
    expect(
      skills.map(({ description, kind, name, source }) => [
        source,
        kind,
        name,
        description,
      ])
    ).toStrictEqual([
      [
        'Claude',
        'command',
        'commit',
        'Create a git commit: staged changes only',
      ],
      ['Agents', 'skill', 'crlf', "Saved on Windows, it's fine"],
      ['Codex', 'skill', 'duplicate', null],
      ['Codex', 'skill', 'merge', null],
      ['Codex', 'skill', 'numeric', null],
      [
        'Claude',
        'skill',
        'pdf',
        'Extract text from PDFs. Use when working with PDF files.',
      ],
      ['Agents', 'skill', 'plain', null],
      ['Codex', 'skill', 'pnpm-helper', '`pnpm` workspace helper'],
      [
        'Claude',
        'skill',
        'release-notes',
        'Drafts release notes from merged PRs.',
      ],
      ['Codex', 'skill', 'tagged-name', 'Shown with its tag'],
      ['Codex', 'skill', 'unparsable', null],
    ])
  })

  it('keeps the body as instructions, or the whole file without front matter', async () => {
    const skills = await localSkills.list()
    expect(
      Object.fromEntries(
        skills.map(({ instructions, name }) => [name, instructions])
      )
    ).toMatchObject({
      crlf: 'Body.',
      pdf: '# PDF\n\nRead the file.',
      plain: 'No front matter at all.',
    })
  })
})
