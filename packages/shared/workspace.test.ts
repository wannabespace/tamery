import { describe, expect, it } from 'bun:test'

import {
  isDefaultWorkspaceMetadata,
  serializeWorkspaceMetadata,
} from './workspace'

describe('isDefaultWorkspaceMetadata', () => {
  it.each([
    serializeWorkspaceMetadata({ default: true }),
    '{"default":true,"extra":1}',
    '{"default":false,"default":true}',
    ' {"default":true} ',
  ])('reads %p as the default workspace', (metadata) => {
    expect(isDefaultWorkspaceMetadata(metadata)).toBe(true)
  })

  it.each([
    null,
    '',
    '{}',
    'null',
    '[]',
    'true',
    'not json',
    '\uFEFF{"default":true}',
    '{"default":false}',
    '{"default":"true"}',
    '{"default":1}',
    '{"default":null}',
  ])('reads %p as another workspace', (metadata) => {
    expect(isDefaultWorkspaceMetadata(metadata)).toBe(false)
  })
})
