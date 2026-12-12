import { xchacha20poly1305 } from '@noble/ciphers/chacha.js'
import { x25519 } from '@noble/curves/ed25519.js'
import { hkdf } from '@noble/hashes/hkdf.js'
import { sha256 } from '@noble/hashes/sha2.js'
import {
  bytesToHex,
  concatBytes,
  randomBytes,
  utf8ToBytes,
} from '@noble/hashes/utils.js'
import {
  Clock,
  Effect,
  Exit,
  Option,
  Result,
  Schema,
  Scope,
  Sink,
  Stream,
} from 'effect'
import { SecureRandom } from 'effect/crypto'
import { Base64 } from 'effect/encoding'

import { challenge } from './auth/challenge'
import { MachineOffline, MachineRefused } from './errors/machine'
import { toLinkResponse } from './machine-link-response'
import { RPC_PATH } from './net/ports'
import { Uuid7 } from './schemas'

export const LINK_VERSION = 1

const PROTOCOL = utf8ToBytes(`tamery machine link ${LINK_VERSION}`)
const PAIRING = utf8ToBytes(`tamery machine pairing ${LINK_VERSION}`)
const COMMITMENT = utf8ToBytes(`tamery pairing commitment ${LINK_VERSION}`)
const ATTESTED = utf8ToBytes(`tamery pairing attestation ${LINK_VERSION}`)
const KEY_LENGTH = 32
const NONCE_LENGTH = 24
const REQUEST_LENGTH = 4 * 1024 * 1024
export const FRAME_LENGTH = 1024 * 1024
const CHUNK_BYTES = 512 * 1024
const MAX_HEADERS = 64
const REORDER_FRAMES = 16
const SESSION_MS = 10 * 60 * 1000
const REQUEST_MS = 60 * 60 * 1000
const MAX_SESSIONS = 256
const LINK_URL = 'http://link.tamery.invalid'
const STRIPPED_HEADERS = new Set(['connection', 'content-length', 'host'])

const toKey = (text: string) => {
  const decoded = Base64.decode(text)
  return Result.isSuccess(decoded) &&
    decoded.success.length === KEY_LENGTH &&
    Base64.encode(decoded.success) === text
    ? decoded.success
    : null
}

/** WARN(security): Canonical base64 only, so two spellings of one key never pass as two keys. */
export const LinkKey = Schema.String.check(
  Schema.makeFilter((text: string) => toKey(text) !== null, {
    message: 'Expected a 32-byte key in canonical base64',
  })
)

const keyBytes = (key: string) => Result.getOrThrow(Base64.decode(key))

const Sealed = (length: number) =>
  Schema.String.check(Schema.isMaxLength(length))

export const LinkRequest = Schema.Union([
  Schema.Struct({
    key: LinkKey,
    kind: Schema.Literal('hello'),
    relayId: Uuid7,
    v: Schema.Int,
  }),
  Schema.Struct({
    kind: Schema.Literal('call'),
    relayId: Uuid7,
    sealed: Sealed(REQUEST_LENGTH),
    session: LinkKey,
    v: Schema.Int,
  }),
])

export const LinkFrame = Schema.Struct({
  data: Sealed(FRAME_LENGTH),
  end: Schema.Boolean,
  seq: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
})

const HeaderList = Schema.Array(
  Schema.Tuple([Schema.String, Schema.String])
).check(Schema.isMaxLength(MAX_HEADERS))

const SealedRequest = Schema.fromJsonString(
  Schema.Struct({
    body: Schema.NullOr(Schema.String),
    headers: HeaderList,
    id: Uuid7,
    method: Schema.Literal('POST'),
    path: Schema.Literals([RPC_PATH, `${RPC_PATH}/`]),
  })
)

const SealedHead = Schema.fromJsonString(
  Schema.Union([
    Schema.Struct({
      headers: HeaderList,
      kind: Schema.Literal('answer'),
      status: Schema.Int.check(
        Schema.isBetween({ maximum: 599, minimum: 200 })
      ),
    }),
    Schema.Struct({ kind: Schema.Literals(['expired', 'repeated']) }),
  ])
)

const encodeHead = (head: typeof SealedHead.Type) =>
  utf8ToBytes(Schema.encodeSync(SealedHead)(head))

export interface LinkKeyPair {
  publicKey: Uint8Array
  secretKey: Uint8Array
}

interface SessionKeys {
  confirm: Uint8Array
  id: string
  request: Uint8Array
  response: Uint8Array
}

const deriveSession = (input: {
  browserKey: Uint8Array
  ee: Uint8Array
  ephemeralKey: Uint8Array
  es: Uint8Array
  machineId: string
  machineKey: Uint8Array
}): SessionKeys => {
  const transcript = sha256(
    concatBytes(
      PROTOCOL,
      utf8ToBytes(input.machineId),
      input.machineKey,
      input.browserKey,
      input.ephemeralKey
    )
  )
  const keys = hkdf(
    sha256,
    concatBytes(input.es, input.ee),
    transcript,
    PROTOCOL,
    96
  )
  return {
    confirm: keys.subarray(0, 32),
    id: bytesToHex(transcript),
    request: keys.subarray(32, 64),
    response: keys.subarray(64),
  }
}

// WARN(security): Version, exchange, direction, position and end are authenticated: the relay can neither reorder, cut, nor move a frame elsewhere.
const frameAad = (
  relayId: string,
  direction: 'hello' | 'request' | 'response',
  seq: number,
  end: boolean
) =>
  utf8ToBytes(`${LINK_VERSION}:${relayId}:${direction}:${seq}:${end ? 1 : 0}`)

const seal = (key: Uint8Array, aad: Uint8Array, data: Uint8Array) => {
  const nonce = randomBytes(NONCE_LENGTH)
  return concatBytes(nonce, xchacha20poly1305(key, nonce, aad).encrypt(data))
}

const open = (
  key: Uint8Array,
  aad: Uint8Array,
  sealed: Uint8Array,
  reason: 'unreadable' | 'unverified'
) =>
  Effect.try({
    catch: () => MachineRefused.of(reason),
    try: () =>
      xchacha20poly1305(key, sealed.subarray(0, NONCE_LENGTH), aad).decrypt(
        sealed.subarray(NONCE_LENGTH)
      ),
  })

const decodeBase64 = (text: string, reason: 'unreadable' | 'unverified') =>
  Effect.fromResult(Base64.decode(text)).pipe(
    Effect.mapError(() => MachineRefused.of(reason))
  )

const decodeText = <A>(
  schema: Schema.Codec<A, string>,
  bytes: Uint8Array,
  reason: 'unreadable' | 'unverified'
) =>
  Schema.decodeUnknownEffect(schema)(new TextDecoder().decode(bytes)).pipe(
    Effect.mapError(() => MachineRefused.of(reason))
  )

const sharedSecret = (
  secretKey: Uint8Array,
  publicKey: Uint8Array,
  reason: 'unreadable' | 'unverified'
) =>
  Effect.try({
    catch: () => MachineRefused.of(reason),
    try: () => x25519.getSharedSecret(secretKey, publicKey),
  })

const withoutHopHeaders = (headers: Iterable<readonly [string, string]>) =>
  Array.from(headers, ([name, value]): [string, string] => [
    name,
    value,
  ]).filter(([name]) => !STRIPPED_HEADERS.has(name.toLowerCase()))

interface PairingTranscript {
  browserNonce: string
  machineId: string
  machineKey: string
  machineNonce: string
}

const transcriptBytes = (transcript: PairingTranscript) =>
  concatBytes(
    utf8ToBytes(transcript.browserNonce),
    utf8ToBytes(transcript.machineNonce),
    keyBytes(transcript.machineKey),
    utf8ToBytes(transcript.machineId)
  )

export const machineLink = {
  /** WARN(security): What each side attests over the link: a swapped key changes it, so Tamery confirms no teammate, who never sees a code, through a relay's key. */
  attestedNonce: (transcript: PairingTranscript, nonce: string) =>
    bytesToHex(
      hkdf(
        sha256,
        concatBytes(transcriptBytes(transcript), utf8ToBytes(nonce)),
        undefined,
        ATTESTED,
        32
      )
    ),
  /** WARN(security): A hash of the browser's nonce: the machine sends its own only after this, so a relay cannot steer the code to match. */
  commitment: (browserNonce: string) =>
    bytesToHex(sha256(concatBytes(COMMITMENT, utf8ToBytes(browserNonce)))),
  encodeKey: (key: Uint8Array) => Base64.encode(key),
  keyPair: (): LinkKeyPair => {
    const secretKey = x25519.utils.randomSecretKey()
    return { publicKey: x25519.getPublicKey(secretKey), secretKey }
  },
  origin: (machineId: string) => `tamery-link://${machineId}`,
  /** WARN(security): Both sides show it; it binds both nonces, the machine's key as each side sees it and the machine id, so a swapped key gives another code. */
  pairingCode: (transcript: PairingTranscript) =>
    challenge.getLinkCode(
      hkdf(sha256, transcriptBytes(transcript), undefined, PAIRING, 64)
    ),
}

const putInOrder = (
  state: { early: Map<number, typeof LinkFrame.Type>; next: number },
  frame: typeof LinkFrame.Type
) => {
  if (frame.seq < state.next || frame.seq >= state.next + REORDER_FRAMES) {
    return Effect.fail(MachineRefused.of('broken'))
  }
  state.early.set(frame.seq, frame)
  const ready: (typeof LinkFrame.Type)[] = []
  for (
    let next = state.early.get(state.next);
    next;
    next = state.early.get(state.next)
  ) {
    state.early.delete(state.next)
    state.next += 1
    ready.push(next)
  }
  return Effect.succeed([state, ready] as const)
}

const readAnswer = <E>(
  frames: Stream.Stream<typeof LinkFrame.Type, E>,
  key: Uint8Array,
  relayId: string
) =>
  frames.pipe(
    Stream.mapAccumEffect(
      () => ({ early: new Map<number, typeof LinkFrame.Type>(), next: 0 }),
      putInOrder
    ),
    Stream.mapEffect((frame) =>
      decodeBase64(frame.data, 'unverified').pipe(
        Effect.flatMap((sealed) =>
          open(
            key,
            frameAad(relayId, 'response', frame.seq, frame.end),
            sealed,
            'unverified'
          )
        ),
        Effect.map((data) => ({ data, end: frame.end }))
      )
    ),
    Stream.concat(Stream.fail(MachineRefused.of('broken'))),
    Stream.takeUntil(({ end }) => end)
  )

// WARN(engine): The fetch's own failure sits a few causes deep in the RPC client's error, so it is looked up there.
export const findLinkFailure = (
  error: unknown
): MachineOffline | MachineRefused | null => {
  if (error instanceof MachineOffline || error instanceof MachineRefused) {
    return error
  }
  return error instanceof Error ? findLinkFailure(error.cause) : null
}

export const makeLinkFetch = Effect.fn(function* makeLinkFetch<E>({
  machineId,
  machineKey,
  relay,
}: {
  machineId: string
  machineKey: string
  relay: (
    request: typeof LinkRequest.Type
  ) => Stream.Stream<typeof LinkFrame.Type, E>
}) {
  const machinePublicKey = keyBytes(machineKey)
  const handshake = Effect.gen(function* handshake() {
    const secretKey = x25519.utils.randomSecretKey()
    const browserKey = x25519.getPublicKey(secretKey)
    const relayId = SecureRandom.uuidV7Unsafe()
    const reply = yield* relay({
      key: machineLink.encodeKey(browserKey),
      kind: 'hello',
      relayId,
      v: LINK_VERSION,
    }).pipe(Stream.runHead)
    if (Option.isNone(reply) || reply.value.seq !== 0 || !reply.value.end) {
      return yield* MachineRefused.of('broken')
    }
    const bytes = yield* decodeBase64(reply.value.data, 'unverified')
    const ephemeralKey = bytes.subarray(0, KEY_LENGTH)
    const keys = deriveSession({
      browserKey,
      ee: yield* sharedSecret(secretKey, ephemeralKey, 'unverified'),
      ephemeralKey,
      es: yield* sharedSecret(secretKey, machinePublicKey, 'unverified'),
      machineId,
      machineKey: machinePublicKey,
    })
    yield* open(
      keys.confirm,
      frameAad(relayId, 'hello', 0, true),
      bytes.subarray(KEY_LENGTH),
      'unverified'
    )
    return { ...keys, session: machineLink.encodeKey(browserKey) }
  })
  const [session, dropSession] = yield* Effect.cachedInvalidateWithTTL(
    handshake,
    (exit) => (Exit.isSuccess(exit) ? SESSION_MS / 2 : 0)
  )

  const call = Effect.fn(function* call(payload: Uint8Array) {
    const current = yield* session
    const relayId = SecureRandom.uuidV7Unsafe()
    const scope = yield* Scope.make()
    const [head, rest] = yield* readAnswer(
      relay({
        kind: 'call',
        relayId,
        sealed: Base64.encode(
          seal(current.request, frameAad(relayId, 'request', 0, true), payload)
        ),
        session: current.session,
        v: LINK_VERSION,
      }),
      current.response,
      relayId
    ).pipe(
      Stream.peel(Sink.head()),
      Scope.provide(scope),
      Effect.onExit((exit) =>
        Exit.isFailure(exit) ? Scope.close(scope, exit) : Effect.void
      )
    )
    if (Option.isNone(head)) {
      return yield* MachineRefused.of('broken')
    }
    const answer = yield* decodeText(SealedHead, head.value.data, 'unverified')
    if (answer.kind !== 'answer') {
      return yield* MachineRefused.of(answer.kind)
    }
    if (head.value.end) {
      yield* Scope.close(scope, Exit.void)
    }
    return toLinkResponse(
      head.value.end
        ? null
        : Stream.toReadableStream(
            rest.pipe(
              Stream.map(({ data }) => data),
              Stream.filter((data) => data.byteLength > 0),
              Stream.ensuring(Scope.close(scope, Exit.void))
            )
          ),
      { headers: withoutHopHeaders(answer.headers), status: answer.status }
    )
  })

  const send = Effect.fn(function* send(request: Request) {
    // WARN(engine): Read through `arrayBuffer`: React Native's `Request` has no `body`.
    const body = new Uint8Array(
      yield* Effect.promise(() => request.arrayBuffer())
    )
    const payload = utf8ToBytes(
      yield* Schema.encodeUnknownEffect(SealedRequest)({
        body: body.byteLength > 0 ? Base64.encode(body) : null,
        headers: withoutHopHeaders(request.headers),
        id: SecureRandom.uuidV7Unsafe(),
        method: request.method,
        path: new URL(request.url).pathname,
      })
    )
    // WARN(security): Never resent: `session` comes unsigned from the relay, and the machine may have run the request already.
    return yield* call(payload).pipe(
      Effect.tapError((error) =>
        error instanceof MachineRefused && error.reason === 'session'
          ? dropSession
          : Effect.void
      )
    )
  })

  // WARN(contract): The membrane for `fetch`: the RPC client hands it a Request and reads the body as a stream.
  return (input: Request | URL | string, init?: RequestInit) =>
    Effect.runPromise(send(new Request(input, init)), {
      signal: init?.signal ?? undefined,
    })
})

interface Session extends SessionKeys {
  expires: number
}

const sentAt = (id: string) =>
  Number.parseInt(`${id.slice(0, 8)}${id.slice(9, 13)}`, 16)

export const makeLinkAnswerer = ({
  answer,
  keyPair,
  machineId,
}: {
  /** WARN(security): `session` is the one the request opened in, never anything the request says, so a pairing offered in one session is taken only in it. */
  answer: (request: Request, session: string) => Promise<Response>
  keyPair: LinkKeyPair
  machineId: string
}) => {
  const sessions = new Map<string, Session>()
  const seen = new Map<string, number>()

  const prune = (now: number) => {
    for (const [key, session] of sessions) {
      if (session.expires < now) {
        sessions.delete(key)
      }
    }
    for (const [id, expires] of seen) {
      if (expires < now) {
        seen.delete(id)
      }
    }
  }

  const hello = Effect.fn(function* hello(
    request: Extract<typeof LinkRequest.Type, { kind: 'hello' }>
  ) {
    const now = yield* Clock.currentTimeMillis
    prune(now)
    const browserKey = keyBytes(request.key)
    const ephemeral = machineLink.keyPair()
    const keys = deriveSession({
      browserKey,
      ee: yield* sharedSecret(ephemeral.secretKey, browserKey, 'unreadable'),
      ephemeralKey: ephemeral.publicKey,
      es: yield* sharedSecret(keyPair.secretKey, browserKey, 'unreadable'),
      machineId,
      machineKey: keyPair.publicKey,
    })
    sessions.delete(request.key)
    if (sessions.size >= MAX_SESSIONS) {
      sessions.delete(sessions.keys().next().value ?? '')
    }
    sessions.set(request.key, { ...keys, expires: now + SESSION_MS })
    return {
      data: Base64.encode(
        concatBytes(
          ephemeral.publicKey,
          seal(
            keys.confirm,
            frameAad(request.relayId, 'hello', 0, true),
            new Uint8Array()
          )
        )
      ),
      end: true,
      seq: 0,
    }
  })

  const toFrames = (
    session: Session,
    relayId: string,
    parts: Stream.Stream<{ data: Uint8Array; end: boolean }, MachineRefused>
  ) =>
    parts.pipe(
      Stream.mapAccum(
        () => 0,
        (seq, { data, end }) =>
          [
            seq + 1,
            [
              {
                data: Base64.encode(
                  seal(
                    session.response,
                    frameAad(relayId, 'response', seq, end),
                    data
                  )
                ),
                end,
                seq,
              },
            ],
          ] as const
      )
    )

  const call = Effect.fn(function* call(
    request: Extract<typeof LinkRequest.Type, { kind: 'call' }>
  ) {
    const now = yield* Clock.currentTimeMillis
    prune(now)
    const session = sessions.get(request.session)
    if (!session) {
      return yield* MachineRefused.of('session')
    }
    const opened = yield* decodeText(
      SealedRequest,
      yield* open(
        session.request,
        frameAad(request.relayId, 'request', 0, true),
        yield* decodeBase64(request.sealed, 'unreadable'),
        'unreadable'
      ),
      'unreadable'
    )
    const sent = sentAt(opened.id)
    // WARN(security): An id is kept until an hour past its own time and refused once older, so it runs at most once whatever the browser's clock says.
    if (sent < now - REQUEST_MS || seen.has(opened.id)) {
      return toFrames(
        session,
        request.relayId,
        Stream.make({
          data: encodeHead({
            kind: seen.has(opened.id) ? 'repeated' : 'expired',
          }),
          end: true,
        })
      )
    }
    seen.set(opened.id, Math.max(now, sent) + REQUEST_MS)
    const body =
      opened.body === null
        ? null
        : new Uint8Array(yield* decodeBase64(opened.body, 'unreadable'))
    const response = yield* Effect.tryPromise((signal) =>
      answer(
        new Request(`${LINK_URL}${opened.path}`, {
          body,
          headers: withoutHopHeaders(opened.headers),
          method: opened.method,
          signal,
        }),
        session.id
      )
    ).pipe(Effect.orElseSucceed(() => new Response(null, { status: 500 })))
    const head = {
      data: encodeHead({
        headers: withoutHopHeaders(response.headers),
        kind: 'answer',
        status: response.status,
      }),
      end: !response.body,
    }
    if (!response.body) {
      return toFrames(session, request.relayId, Stream.make(head))
    }
    const { body: responseBody } = response
    return toFrames(
      session,
      request.relayId,
      Stream.make(head).pipe(
        Stream.concat(
          Stream.fromReadableStream({
            evaluate: () => responseBody,
            onError: () => MachineRefused.of('broken'),
          }).pipe(
            Stream.flatMap((chunk) =>
              Stream.range(
                0,
                Math.ceil(chunk.byteLength / CHUNK_BYTES) - 1
              ).pipe(
                Stream.map((index) => ({
                  data: chunk.subarray(
                    index * CHUNK_BYTES,
                    (index + 1) * CHUNK_BYTES
                  ),
                  end: false,
                }))
              )
            )
          )
        ),
        Stream.concat(Stream.make({ data: new Uint8Array(), end: true }))
      )
    )
  })

  return (
    request: typeof LinkRequest.Type
  ): Stream.Stream<typeof LinkFrame.Type, MachineRefused> => {
    if (request.v !== LINK_VERSION) {
      return Stream.fail(MachineRefused.of('version'))
    }
    return request.kind === 'hello'
      ? Stream.fromEffect(hello(request))
      : Stream.unwrap(call(request))
  }
}
