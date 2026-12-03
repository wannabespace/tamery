import { expect, test } from 'bun:test'

import { ORPCError } from '@orpc/server'
import { schemaStatus } from '@tamery/shared/errors/http'

import { ERROR_STATUS, LEGACY_CODES, toORPCError } from '~/orpc/errors'

for (const [legacy, code] of LEGACY_CODES) {
  test(`${legacy.name} answers old clients as ${code}`, () => {
    const error = Reflect.construct(legacy, [{ message: 'legacy' }])
    const answered = toORPCError(error)

    expect(answered).toBeInstanceOf(ORPCError)
    expect(answered).toMatchObject({ code, message: error.message })
    expect(ERROR_STATUS[code]).toBe(schemaStatus(legacy))
  })
}

test('an error with no legacy code answers the common code of its status', async () => {
  const { MissingPermission } =
    await import('@tamery/shared/errors/permissions')

  expect(toORPCError(MissingPermission.of('ai.chat.use'))).toMatchObject({
    code: 'FORBIDDEN',
  })
})

test('an unexpected error stays unexpected', () => {
  expect(toORPCError(new Error('boom'))).toBeNull()
})
