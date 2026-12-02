import crypto from 'node:crypto'

import { Cause, Effect, Redacted, Schema } from 'effect'

import { safeEqual } from '~/lib/safe-equal'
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

// WARN(contract): oRPC's error body, which ToDesktop's delivery log shows.
const errorResponse = (status: number, code: string, message: string) =>
  Response.json({ json: { code, defined: true, message, status } }, { status })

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

export const todesktopWebhook = Effect.fn(function* todesktopWebhook(
  request: Request
) {
  const config = yield* ApiConfig
  const webhookSecret = config.TODESKTOP_WEBHOOK_SECRET

  if (!webhookSecret) {
    return errorResponse(
      500,
      'INTERNAL_SERVER_ERROR',
      'TODESKTOP_WEBHOOK_SECRET is not set'
    )
  }

  if (!config.GITHUB_TOKEN) {
    return errorResponse(
      500,
      'INTERNAL_SERVER_ERROR',
      'GITHUB_TOKEN is not set'
    )
  }

  const rawBody = yield* Effect.promise(() => request.text())
  const signature = request.headers.get('X-ToDesktop-HMAC-SHA256')

  if (!signature) {
    return errorResponse(
      401,
      'UNAUTHORIZED',
      'Missing X-ToDesktop-HMAC-SHA256 header'
    )
  }

  if (
    !verifyWebhookSignature(rawBody, signature, Redacted.value(webhookSecret))
  ) {
    return errorResponse(401, 'UNAUTHORIZED', 'Invalid webhook signature')
  }

  return yield* Effect.gen(function* draftRelease() {
    const build = yield* Schema.decodeUnknownEffect(toDesktopBuild)(rawBody)
    const release = yield* Effect.andThen(Releases, (service) =>
      service.draft(build.appVersion, build.versionControlInfo?.commitId)
    )

    yield* Effect.log('ToDesktop build drafted a release').pipe(
      Effect.annotateLogs({
        build: { appVersion: build.appVersion, id: build.buildId },
        release: {
          id: release.id,
          tagName: release.tag_name,
          url: release.html_url,
        },
      })
    )

    return Response.json({})
  }).pipe(
    Effect.catchCause((cause) => {
      const error = Cause.squash(cause)
      return Effect.succeed(
        errorResponse(
          500,
          'INTERNAL_SERVER_ERROR',
          error instanceof Error ? error.message : String(error)
        )
      )
    })
  )
})
