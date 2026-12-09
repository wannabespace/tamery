import { expect, test } from 'bun:test'

import { models } from '../../models/list'
import { dictationFor, TAMERY_ACCOUNT } from './own-key'

const modelIdOf = (key: Parameters<typeof dictationFor>[0]) => {
  const dictation = dictationFor(key)
  return (
    dictation && {
      kind: dictation.kind,
      modelId:
        typeof dictation.model === 'string'
          ? dictation.model
          : dictation.model.modelId,
    }
  )
}

test('dictation runs one fixed model per way of paying', () => {
  expect(modelIdOf(TAMERY_ACCOUNT)).toEqual({
    kind: 'prompt',
    modelId: models.transcribe.modelId,
  })
  expect(modelIdOf({ key: 'k', provider: 'google' })).toEqual({
    kind: 'prompt',
    modelId: 'gemini-3.8-flash',
  })
  expect(modelIdOf({ key: 'k', provider: 'openrouter' })).toEqual({
    kind: 'prompt',
    modelId: 'google/gemini-3.8-flash',
  })
  expect(modelIdOf({ key: 'k', provider: 'openai' })).toEqual({
    kind: 'transcription',
    modelId: 'gpt-transcribe',
  })
})

test('a key whose models take no audio has no dictation', () => {
  expect(dictationFor({ key: 'k', provider: 'claude' })).toBeNull()
  expect(
    dictationFor({
      baseUrl: 'https://llm.example.com/v1',
      key: null,
      model: 'local',
      provider: 'endpoint',
    })
  ).toBeNull()
})
