import { expect, test } from 'bun:test'

import { render } from '@react-email/components'
import { Effect, Layer, ManagedRuntime } from 'effect'
import type { CreateBatchOptions } from 'resend'

import { ApiConfig } from '~/platform/config'
import { Resend } from '~/platform/resend'

import { Contact } from './contact'

test('the confirmation links to the main site', async () => {
  const sent: CreateBatchOptions[] = []
  const runtime = ManagedRuntime.make(
    Contact.layer.pipe(
      Layer.provide(
        Layer.mergeAll(
          Layer.succeed(ApiConfig, { MAIN_URL: 'https://main.test' } as never),
          Layer.succeed(Resend, {
            batch: {
              send: (emails: CreateBatchOptions) => {
                sent.push(emails)
                return Promise.resolve({ data: { data: [] }, error: null })
              },
            },
          } as never)
        )
      )
    )
  )

  await runtime.runPromise(
    Effect.andThen(Contact, (contact) =>
      contact.send({ email: 'me@example.com', name: 'Me' }, 'Hello')
    )
  )

  const html = await render(sent[0]?.[1]?.react)
  expect(html).toContain('https://main.test/logo.png')
})
