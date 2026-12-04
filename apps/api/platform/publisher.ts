import {
  Context,
  Effect,
  Layer,
  Option,
  PubSub,
  RcMap,
  Schema,
  Stream,
} from 'effect'
import { Redis } from 'effect/persistence'

const Envelope = Schema.Struct({ key: Schema.String, value: Schema.Unknown })
const decodeEnvelope = Schema.decodeUnknownEffect(
  Schema.fromJsonString(Envelope)
)
const encodeEnvelope = Schema.encodeSync(Schema.fromJsonString(Envelope))

// WARN(race): A subscriber that stops reading keeps only its newest events, so a stalled stream cannot grow memory until it closes.
const SUBSCRIBER_BUFFER = 1024

const make = Effect.gen(function* makePublisher() {
  const redis = yield* Redis.Redis
  // WARN(engine): `Redis.subscribe` opens a connection per call, so each instance holds one per channel and fans its keys out in memory.
  const hubs: RcMap.RcMap<
    string,
    PubSub.PubSub<typeof Envelope.Type>
  > = yield* RcMap.make({
    idleTimeToLive: '1 minute',
    lookup: Effect.fn('Publisher.hub')(function* hub(channel: string) {
      const pubsub = yield* PubSub.unbounded<typeof Envelope.Type>()
      const messages = yield* redis.subscribe(channel)
      yield* Stream.fromQueue(messages).pipe(
        Stream.runForEach(({ message }) =>
          decodeEnvelope(message).pipe(
            Effect.flatMap((envelope) => PubSub.publish(pubsub, envelope)),
            Effect.catch((error) =>
              Effect.logError('Unreadable publisher message', error)
            )
          )
        ),
        Effect.catch((error) =>
          Effect.logError('Publisher channel closed', error)
        ),
        // WARN(race): A closed subscription ends its streams and leaves the map, so clients resubscribe on a new connection.
        Effect.andThen(PubSub.shutdown(pubsub)),
        Effect.andThen(RcMap.invalidate(hubs, channel).pipe(Effect.forkDetach)),
        Effect.annotateLogs({ channel }),
        Effect.forkScoped
      )
      return pubsub
    }),
  })

  return <
    S extends Schema.Top & {
      readonly DecodingServices: never
      readonly EncodingServices: never
    },
  >(
    channel: string,
    schema: S
  ) => {
    const codec = Schema.toCodecJson(schema)
    const encode = Schema.encodeEffect(codec)
    const decode = Schema.decodeUnknownOption(codec)
    return {
      // WARN(race): Callers never wait on a publish: while Redis is down the client queues commands, so an awaited one hangs the write.
      publish: (key: string, value: S['Type']) =>
        encode(value).pipe(
          Effect.flatMap((encoded) =>
            redis.send(
              'PUBLISH',
              channel,
              encodeEnvelope({ key, value: encoded })
            )
          ),
          Effect.catchCause((cause) =>
            Effect.logError('Publish failed', cause)
          ),
          Effect.annotateLogs({ channel }),
          Effect.forkDetach,
          Effect.asVoid
        ),
      subscribe: (key: string): Stream.Stream<S['Type']> =>
        Stream.unwrap(
          RcMap.get(hubs, channel).pipe(
            Effect.flatMap((pubsub) =>
              Stream.fromPubSub(pubsub).pipe(
                Stream.filter((envelope) => envelope.key === key),
                Stream.toQueue({
                  capacity: SUBSCRIBER_BUFFER,
                  strategy: 'sliding',
                })
              )
            ),
            Effect.map((own) =>
              Stream.fromQueue(own).pipe(
                Stream.map((envelope) => decode(envelope.value)),
                Stream.filter(Option.isSome),
                Stream.map((value) => value.value)
              )
            )
          )
        ),
    }
  }
})

export class Publisher extends Context.Service<
  Publisher,
  Effect.Success<typeof make>
>()('platform/Publisher') {
  static readonly layer = Layer.effect(this, make)

  static readonly channel = <
    S extends Schema.Top & {
      readonly DecodingServices: never
      readonly EncodingServices: never
    },
  >(
    channel: string,
    schema: S
  ) => Publisher.pipe(Effect.map((publisher) => publisher(channel, schema)))
}
