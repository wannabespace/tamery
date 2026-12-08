import { Cause, Effect, Exit, Layer, Predicate, Schema, Tracer } from 'effect'
import {
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
  HttpIncomingMessage,
} from 'effect/http'
import {
  OtlpExporter,
  OtlpSerialization,
  OtlpTracer,
} from 'effect/observability'

import { ApiConfig } from './config'

const TOKEN_URL =
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token'

const errorType = (error: unknown) => {
  if (Predicate.hasProperty(error, '_tag')) {
    return String(error._tag)
  }
  return error instanceof Error ? error.name : typeof error
}

const typeOnly = (cause: Cause.Cause<unknown>) =>
  Cause.fromReasons(
    cause.reasons.map((reason) => {
      if (Cause.isFailReason(reason)) {
        const type = errorType(reason.error)
        return Cause.makeFailReason({ message: type, name: type })
      }
      if (Cause.isDieReason(reason)) {
        const type = errorType(reason.defect)
        return Cause.makeDieReason({ message: type, name: type })
      }
      return reason
    })
  )

/** WARN(security): A span exports its failure's message and stack, which can hold bound values, tokens or chat text: keep the type, the message stays in the log. */
export const withoutMessages = (tracer: Tracer.Tracer): Tracer.Tracer => ({
  ...tracer,
  span(options) {
    const span = tracer.span(options)
    const end = span.end.bind(span)
    span.end = (endTime, exit) =>
      end(
        endTime,
        Exit.isFailure(exit) ? Exit.failCause(typeOnly(exit.cause)) : exit
      )
    return span
  },
})

const googleClient = Effect.gen(function* makeGoogleClient() {
  const client = HttpClient.filterStatusOk(yield* HttpClient.HttpClient)
  const token = yield* client
    .execute(
      HttpClientRequest.get(TOKEN_URL).pipe(
        HttpClientRequest.setHeader('Metadata-Flavor', 'Google')
      )
    )
    .pipe(
      Effect.flatMap(
        HttpIncomingMessage.schemaBodyJson(
          Schema.Struct({ access_token: Schema.String })
        )
      ),
      Effect.orDie,
      // WARN(engine): The metadata server's token lasts an hour; a failed fetch must not be cached.
      Effect.cachedWithTTL((exit) => (Exit.isSuccess(exit) ? '45 minutes' : 0))
    )
  return HttpClient.mapRequestEffect(client, (request) =>
    token.pipe(
      Effect.map(({ access_token }) =>
        HttpClientRequest.bearerToken(request, access_token)
      )
    )
  )
})

export const tracingLayer = Layer.unwrap(
  ApiConfig.pipe(
    Effect.map(({ GOOGLE_CLOUD_PROJECT }) =>
      GOOGLE_CLOUD_PROJECT
        ? Layer.effect(
            Tracer.Tracer,
            OtlpTracer.make({
              resource: {
                attributes: { 'gcp.project_id': GOOGLE_CLOUD_PROJECT },
                serviceName: 'api',
              },
              url: 'https://telemetry.googleapis.com/v1/traces',
            }).pipe(Effect.map(withoutMessages))
          ).pipe(
            Layer.provideMerge(OtlpExporter.layerFlusher),
            Layer.provide(Layer.effect(HttpClient.HttpClient, googleClient)),
            Layer.provide(FetchHttpClient.layer),
            Layer.provide(OtlpSerialization.layerProtobuf)
          )
        : Layer.empty
    )
  )
)
