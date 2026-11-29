export const AI_KEY_PROVIDERS = {
  anthropic: 'Anthropic',
  google: 'Google',
  openai: 'OpenAI',
  openrouter: 'OpenRouter',
} as const

export type AiKeyProvider = keyof typeof AI_KEY_PROVIDERS

// oxlint-disable-next-line tamery/no-comments
// Default first; Anthropic's models take no audio.
const DICTATION_MODELS: Record<AiKeyProvider, { id: string; name: string }[]> =
  {
    anthropic: [],
    google: [
      { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash' },
      { id: 'gemini-4-argon', name: 'Gemini 4 Argon' },
    ],
    openai: [
      { id: 'gpt-4o-transcribe', name: 'GPT-4o Transcribe' },
      { id: 'gpt-4o-mini-transcribe', name: 'GPT-4o mini Transcribe' },
      { id: 'whisper-1', name: 'Whisper' },
    ],
    openrouter: [
      { id: 'google/gemini-3.8-flash', name: 'Gemini 3.8 Flash' },
      { id: 'google/gemini-4-argon', name: 'Gemini 4 Argon' },
    ],
  }

export const getDictationModels = (providers: AiKeyProvider[]) =>
  providers.flatMap((provider) =>
    DICTATION_MODELS[provider].map((model) => ({ ...model, provider }))
  )

export const getDictationModel = (
  providers: AiKeyProvider[],
  picked: string | null
) => {
  const offered = getDictationModels(providers)
  return offered.find(({ id }) => id === picked) ?? offered[0] ?? null
}
