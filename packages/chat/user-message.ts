import type { AppUIMessage } from '@tamery/ai/message'
import { SecureRandom } from 'effect/crypto'

export const userMessage = (text: string): AppUIMessage => ({
  id: SecureRandom.uuidV7Unsafe(),
  parts: [{ text, type: 'text' }],
  role: 'user',
})
