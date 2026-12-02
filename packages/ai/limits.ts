export const AI_QUERY_LIMITS = {
  context: 60_000,
  error: 4000,
  imageBytes: 5 * 1024 * 1024,
  images: 4,
  prompt: 2000,
  query: 30_000,
} as const

export interface AgentBudget {
  steps: number
  tokens: number
}

export const CHAT_LIMITS = {
  attachmentBytes: 5 * 1024 * 1024,
  attachmentTypes: new Set([
    'application/pdf',
    'image/gif',
    'image/jpeg',
    'image/png',
    'image/webp',
  ]),
  attachments: 4,
  excerpt: 4000,
  message: { steps: 25, tokens: 500_000 },
  subagentTitle: 200,
} as const

export const DICTATION = { sampleRate: 16_000, seconds: 120 } as const
