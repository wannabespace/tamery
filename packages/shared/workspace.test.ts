import { describe, expect, it } from 'bun:test'

import {
  isDefaultWorkspaceMetadata,
  resolveActiveWorkspace,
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

describe('resolveActiveWorkspace', () => {
  const personal = {
    id: 'personal',
    metadata: serializeWorkspaceMetadata({ default: true }),
  }
  const team = { id: 'team', metadata: null }

  it('prefers the active workspace', () => {
    expect(resolveActiveWorkspace([personal, team], 'team')).toBe(team)
  })

  it.each([null, 'gone'])(
    'falls back to the default workspace for %p',
    (activeId) => {
      expect(resolveActiveWorkspace([team, personal], activeId)).toBe(personal)
    }
  )

  it('takes the first workspace when none is the default', () => {
    expect(resolveActiveWorkspace([team], null)).toBe(team)
  })

  it('answers null for no workspaces', () => {
    expect(resolveActiveWorkspace([], null)).toBeNull()
  })
})
