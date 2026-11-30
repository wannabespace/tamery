import { expect, test } from 'bun:test'

import { SUBSCRIPTION_PAST_DUE_MESSAGE } from '@tamery/shared/constants'
import { Effect, Layer, ManagedRuntime } from 'effect'

import { ApiConfig } from '~/platform/config'

const { Subscriptions } = await import('~/modules/billing')
const { Banner } = await import('./banner')

const pastDue = { status: 'past_due', userId: 'owner' }

const banner = await ManagedRuntime.make(
  Banner.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(ApiConfig, {
          BANNER_TEXT: 'Maintenance tonight',
        } as never),
        Layer.succeed(Subscriptions, {
          get: () => Effect.succeed(pastDue),
        } as never)
      )
    )
  )
).runPromise(Banner)

const textsFor = (userId: string | null, isAppOutdated = false) =>
  Effect.runPromise(
    banner
      .get({ isAppOutdated, userId })
      .pipe(Effect.map((items) => items.map(({ text }) => text)))
  )

test('only the payer of a past-due plan sees the payment banner', async () => {
  expect(await textsFor('owner')).toContain(SUBSCRIPTION_PAST_DUE_MESSAGE)
  expect(await textsFor('seat-holder')).not.toContain(
    SUBSCRIPTION_PAST_DUE_MESSAGE
  )
  expect(await textsFor(null)).not.toContain(SUBSCRIPTION_PAST_DUE_MESSAGE)
})

test('the configured text and an outdated desktop app add their banners', async () => {
  const texts = await textsFor(null, true)

  expect(texts).toContain('Maintenance tonight')
  expect(texts.some((text) => text.includes('outdated version'))).toBe(true)
  expect(await textsFor(null)).not.toContainEqual(
    expect.stringContaining('outdated version')
  )
})
