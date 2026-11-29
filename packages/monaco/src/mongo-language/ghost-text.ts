import { codeChars } from '@tamery/mongo/lexer'
import { splitStatements, statementAt } from '@tamery/mongo/statements'

import type { GhostTextLanguage } from '../query-language/ghost-text-language'
import { neighbourhood } from '../query-language/ghost-text-language'

const NOT_MONGO = /```|^\(empty response\b/iu

// oxlint-disable-next-line tamery/no-comments
// Sync with @tamery/mongo/parse: the runner runs only db.<collection>.<method>(…) chains.
const UNRUNNABLE_JS = /\bfunction\b|=>|\.(?:forEach|map|filter|reduce)\s*\(/u

export const mongoGhostLanguage = (): GhostTextLanguage => ({
  inString: (before) => codeChars(before).state.open === 'string',
  looksInvalid: (suggestion) =>
    NOT_MONGO.test(suggestion) || UNRUNNABLE_JS.test(suggestion),
  needsLeadingSpace: () => false,
  trimToStatement: (before, reply) => {
    const statement = splitStatements(before + reply).find(
      ({ terminatorEnd }) => terminatorEnd > before.length
    )
    return statement && statement.terminatorEnd > statement.end
      ? reply.slice(0, statement.terminatorEnd - before.length)
      : reply
  },
  window: (text, offset) => {
    const statements = splitStatements(text)
    return neighbourhood(
      statements,
      statementAt(statements, offset, text),
      text.length
    )
  },
})
