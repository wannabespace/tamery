import { beforeEach, expect, mock, test } from 'bun:test'
import { createHmac } from 'node:crypto'

import { Effect, Layer, ManagedRuntime, Redacted } from 'effect'
import { FetchHttpClient } from 'effect/http'
import { Redis } from 'effect/persistence'

import { BackgroundWork } from '~/platform/background'
import { ApiConfig } from '~/platform/config'
import { Emails } from '~/platform/emails'
import { GitHub } from '~/platform/github'

import { Releases } from '../releases'
import { todesktopWebhook } from './todesktop'

const TODESKTOP_WEBHOOK_SECRET = 'todesktop_test'

const sendEmail = mock(() => Effect.succeed(true))
const createRelease = mock(() =>
  Promise.resolve({
    data: { body: null, html_url: '', id: 1, tag_name: 'v1.2.3' },
  })
)

const runtime = ManagedRuntime.make(
  Releases.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        BackgroundWork.layer,
        FetchHttpClient.layer,
        Layer.succeed(Redis.Redis, {
          send: () => Effect.die('unused'),
        } as never),
        Layer.succeed(ApiConfig, {
          ALERTS_EMAIL: 'alerts@tamery.test',
          GITHUB_TOKEN: Redacted.make('test'),
          TODESKTOP_WEBHOOK_SECRET: Redacted.make(TODESKTOP_WEBHOOK_SECRET),
        } as never),
        Layer.succeed(Emails, { send: sendEmail } as never),
        Layer.succeed(GitHub, {
          rest: { repos: { createRelease, updateRelease: mock() } },
        } as never)
      )
    )
  )
)

beforeEach(() => {
  createRelease.mockClear()
  sendEmail.mockClear()
})

const todesktopBuild = JSON.stringify({
  appVersion: '1.2.3',
  buildId: 'build',
})

const postTodesktop = (secret: string) =>
  runtime.runPromise(
    todesktopWebhook(
      new Request('https://api.tamery.test/rpc/webhooks/todesktop', {
        body: todesktopBuild,
        headers: {
          'content-type': 'application/json',
          'X-ToDesktop-HMAC-SHA256': createHmac('sha256', secret)
            .update(todesktopBuild)
            .digest('hex'),
        },
        method: 'POST',
      })
    )
  )

test('ToDesktop: a signed build drafts a GitHub release for its version', async () => {
  const response = await postTodesktop(TODESKTOP_WEBHOOK_SECRET)

  expect(response.status).toBe(200)
  expect(createRelease).toHaveBeenCalledWith(
    expect.objectContaining({ draft: true, tag_name: 'v1.2.3' })
  )
  expect(sendEmail).toHaveBeenCalledWith(
    expect.objectContaining({
      subject: 'Release 1.2.3 is drafted',
      to: 'alerts@tamery.test',
    })
  )
})

test('ToDesktop: a build signed with another secret is refused', async () => {
  const response = await postTodesktop('todesktop_other')

  expect(response.status).toBe(401)
  expect(createRelease).not.toHaveBeenCalled()
  expect(sendEmail).not.toHaveBeenCalled()
})
