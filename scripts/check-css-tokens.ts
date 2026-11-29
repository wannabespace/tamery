import { readFileSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const DECLARATION = /(?<property>-{0,2}[\w-]+)\s*:\s*(?<value>[^;{}]+);/gu
const THEME_COLOR = /--color-(?<name>[\w-]+)\s*:\s*var\(--\k<name>[,)]/gu
const OKLCH_MIX = /color-mix\(\s*in\s+oklch\b/u
const PAINT_PROPERTY =
  /^(?:color|caret-color|outline(?:-color)?|--tw-ring-color|text-decoration-color|border(?:-[\w-]+)?)$/u
const BODY = /var\(--(?:color-)?body\)/u

const root = path.join(import.meta.dirname, '..')

const sheets = [
  ...new Bun.Glob('{apps,packages}/*/src/**/*.css').scanSync(root),
].map((file) => ({
  file,
  text: readFileSync(path.join(root, file), 'utf-8').replaceAll(
    /\/\*[\s\S]*?\*\//gu,
    (comment) => comment.replaceAll(/[^\n]/gu, ' ')
  ),
}))

const colorTokens = new Set(
  sheets.flatMap(({ text }) =>
    [...text.matchAll(THEME_COLOR)].map(([, name]) => `--${name}`)
  )
)

const tokenProblem = (property: string, value: string) => {
  if (colorTokens.has(property)) {
    const literal =
      property === '--body' ? value.replace('var(--surface-alpha)', '') : value
    if (!literal.startsWith('oklch(') || literal.includes('var(')) {
      return `${property} must be a literal oklch(), never var(--other)`
    }
  }
  if (OKLCH_MIX.test(value)) {
    return 'color-mix in oklch rotates hue: mix in oklab'
  }
  if (PAINT_PROPERTY.test(property) && BODY.test(value)) {
    return `--body is never a text, ring or border colour (${property})`
  }
  return null
}

const problems = sheets.flatMap(({ file, text }) =>
  [...text.matchAll(DECLARATION)].flatMap(
    ({ 0: declaration, index, 1: property = '', 2: value = '' }) => {
      const problem = tokenProblem(property, value.trim())
      const line = text.slice(0, index).split('\n').length
      return problem
        ? [`${file}:${line}: ${problem}: ${declaration.trim()}`]
        : []
    }
  )
)

if (problems.length > 0) {
  process.stderr.write(`${problems.join('\n')}\n`)
  process.exitCode = 1
}
