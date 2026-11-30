import crypto from 'node:crypto'

import { Cause, Effect, Redacted, Schema } from 'effect'

import { safeEqual } from '~/lib/safe-equal'
import { orpc } from '~/orpc'
import { ApiConfig } from '~/platform/config'

import { Releases } from '../../releases'

const toDesktopBuild = Schema.fromJsonString(
  Schema.Struct({
    appVersion: Schema.String,
    buildId: Schema.String,
    versionControlInfo: Schema.optionalKey(
      Schema.Struct({ commitId: Schema.String })
    ),
  })
)

const verifyWebhookSignature = (
  requestBody: string,
  signature: string,
  secret: string
) => {
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(requestBody)
    .digest('hex')

  return safeEqual(signature, expectedSignature)
}

export const todesktop = orpc
  .errors({
    INTERNAL_SERVER_ERROR: {},
    UNAUTHORIZED: {},
  })
  .effect(function* todesktopHandler({ context, errors }) {
    const config = yield* ApiConfig
    const webhookSecret = config.TODESKTOP_WEBHOOK_SECRET

    if (!webhookSecret) {
      return yield* Effect.fail(
        errors.INTERNAL_SERVER_ERROR({
          message: 'TODESKTOP_WEBHOOK_SECRET is not set',
        })
      )
    }

    if (!config.GITHUB_TOKEN) {
      return yield* Effect.fail(
        errors.INTERNAL_SERVER_ERROR({ message: 'GITHUB_TOKEN is not set' })
      )
    }

    const rawBody = yield* Effect.promise(() => context.request.text())
    const signature = context.request.headers.get('X-ToDesktop-HMAC-SHA256')

    if (!signature) {
      return yield* Effect.fail(
        errors.UNAUTHORIZED({
          message: 'Missing X-ToDesktop-HMAC-SHA256 header',
        })
      )
    }

    if (
      !verifyWebhookSignature(rawBody, signature, Redacted.value(webhookSecret))
    ) {
      return yield* Effect.fail(
        errors.UNAUTHORIZED({ message: 'Invalid webhook signature' })
      )
    }

    yield* Effect.gen(function* draftRelease() {
      const build = yield* Schema.decodeUnknownEffect(toDesktopBuild)(rawBody)
      const release = yield* Effect.andThen(Releases, (service) =>
        service.draft(build.appVersion, build.versionControlInfo?.commitId)
      )

      context.addLogData({
        build: { appVersion: build.appVersion, id: build.buildId },
        release: {
          id: release.id,
          tagName: release.tag_name,
          url: release.html_url,
        },
      })
    }).pipe(
      Effect.catchCause((cause) => {
        const error = Cause.squash(cause)
        return Effect.fail(
          errors.INTERNAL_SERVER_ERROR({
            message: error instanceof Error ? error.message : String(error),
          })
        )
      })
    )
  })
