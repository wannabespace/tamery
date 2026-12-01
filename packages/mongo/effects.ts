import { Result } from 'effect'

import type { MethodEffect } from './methods'
import { getEffect, parseScript } from './parse'

const effectsIn = (text: string) =>
  Result.try(() => parseScript(text))
    .pipe(Result.getOrElse(() => []))
    .map((call) => ({ effect: getEffect(call), method: call.method }))

const DESTRUCTIVE = new Set<MethodEffect>(['command', 'drop', 'write'])
const CATALOG = new Set<MethodEffect>(['command', 'create', 'drop'])
const DATA = new Set<MethodEffect>(['command', 'insert', 'write'])

export const destructiveMethods = (text: string) => [
  ...new Set(
    effectsIn(text)
      .filter(({ effect }) => DESTRUCTIVE.has(effect))
      .map(({ method }) => method)
  ),
]

export const invalidatesCatalog = (text: string) =>
  effectsIn(text).some(({ effect }) => CATALOG.has(effect))

export const writesData = (text: string) =>
  effectsIn(text).some(({ effect }) => DATA.has(effect))

const ADDITIVE = new Set<MethodEffect>(['create', 'insert'])

export const additiveOnly = (text: string) => {
  const effects = effectsIn(text)
  return (
    effects.some(({ effect }) => ADDITIVE.has(effect)) &&
    effects.every(({ effect }) => ADDITIVE.has(effect) || effect === 'read')
  )
}

// WARN(security): Text that does not parse is never read-only: nothing proves what it would run.
export const readsOnly = (text: string) => {
  const effects = effectsIn(text)
  return effects.length > 0 && effects.every(({ effect }) => effect === 'read')
}
