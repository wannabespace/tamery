import type { TelemetryOptions } from 'ai'
import { generateText } from 'ai'
import { Effect } from 'effect'

import { CHAT_LIMITS } from '../../limits'
import type { AppUIMessage } from '../../message'
import { textFromMessage } from '../../message'
import { section } from '../../prompt'
import { providerCall } from '../../provider-error'
import { SKIPPED } from '../../tools'
import type { PayingKey } from '../models/own-key'
import { modelsFor } from '../models/own-key'

const SUGGESTION_MAX_LENGTH = 60

const SUGGESTION_INSTRUCTIONS = [
  "Guess the user's next message in a chat with a database assistant, from their last message under MESSAGE and the assistant's answer under ANSWER.",
  'Write it as the user would type it to the assistant: a short request that takes the work one natural step further, never a reply to the answer and never a question to the user.',
  'Never a request to run, approve, apply, save or retry a change or its draft: the user decides those with buttons on the change, and a change they declined stays declined, so after a decline suggest a different step or nothing. Never a request for something that does not exist yet, such as a link nobody created, or for what the assistant cannot do here, such as opening a chat or acting in another connection.',
  'Never echo a question the answer asked the user ("What columns would you prefer"): when the answer waits for their choice, suggest nothing.',
  `Use the user's language. At most ${SUGGESTION_MAX_LENGTH} characters, sentence case, no trailing punctuation, no quotes.`,
  'Example: Show the 10 newest rows of that table',
  'Return only the message text, or nothing when no follow-up is obvious.',
].join('\n')

export const generateNextPrompt = (data: {
  messages: AppUIMessage[]
  key: PayingKey
  telemetry: TelemetryOptions
}) => {
  const asked = data.messages.findLast((message) => message.role === 'user')
  const answered = data.messages.at(-1)
  const question = asked ? textFromMessage(asked) : ''
  const answer = answered?.role === 'assistant' ? textFromMessage(answered) : ''
  const leavesWaiting = answered?.parts.some(
    (part) =>
      ((part.type === 'tool-execute' || part.type === 'tool-ask_user') &&
        part.state === 'input-available') ||
      (part.type === 'tool-execute' &&
        part.state === 'output-error' &&
        part.errorText === SKIPPED)
  )
  if (!(question && answer) || leavesWaiting) {
    return Effect.succeed(null)
  }

  return providerCall(() =>
    generateText({
      instructions: SUGGESTION_INSTRUCTIONS,
      maxOutputTokens: 48,
      maxRetries: 0,
      model: modelsFor(data.key).fast,
      prompt: [
        section('MESSAGE', question.slice(0, CHAT_LIMITS.excerpt)),
        section('ANSWER', answer.slice(-CHAT_LIMITS.excerpt)),
      ].join('\n\n'),
      telemetry: data.telemetry,
    })
  ).pipe(
    Effect.map(({ text }) => {
      const suggestion = text.trim()
      // WARN(security): A leading `!` would run the suggestion as SQL on Tab and Enter.
      return suggestion &&
        !suggestion.startsWith('!') &&
        suggestion.length <= SUGGESTION_MAX_LENGTH
        ? suggestion
        : null
    })
  )
}
