import { Buffer } from 'node:buffer'
import { createHmac, hkdfSync } from 'node:crypto'
import { once } from 'node:events'

import type { AppMessagePart, AppUIMessage } from '@tamery/ai/message'
import { isContinue, isSqlRun } from '@tamery/ai/message'
import { section } from '@tamery/ai/prompt'
import { env } from '@tamery/db/env'
import {
  attachmentRef,
  chatAttachmentsPrefix,
  parseAttachmentRef,
} from '@tamery/shared/ai/attachments'
import { UNTRUSTED_FILE_NOTE } from '@tamery/shared/ai/mcp'
import { parseKeyring } from '@tamery/shared/crypto/node'
import { isFileUIPart } from 'ai'
import { S3Client } from 'bun'
import { Context, Effect, Layer, Redacted, Semaphore } from 'effect'
import { SecureRandom } from 'effect/crypto'

import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'
import { safeEqual } from '~/platform/safe-equal'

import type { PdfText } from './pdf-text'

export const FRESH_ATTACHMENTS = { bytes: 10 * 1024 * 1024, turns: 3 } as const

const MODEL_IMAGE = { edge: 1568, maxPixels: 25_000_000 } as const

const PDF_TEXT = { max: 400_000, pages: 300, perPage: 100 } as const

const MODEL_COPY_TIMEOUT_MS = 20_000

const LINKED_PAGE = 10

// WARN(engine): A link changes only weekly, so the provider's cached transcript prefix stays the same.
const LINK_WEEK_SECONDS = 7 * 24 * 60 * 60

interface Ref {
  chatId: string
  id: string
}

interface Keys {
  copy: string
  file: string
  text: string
}

const linkKey = (secret: string) =>
  Buffer.from(hkdfSync('sha256', secret, '', 'tamery/attachment-link/v1', 32))

const signature = (key: Buffer, ref: Ref, expires: number) =>
  createHmac('sha256', key)
    .update(`${ref.chatId}/${ref.id}/${expires}`)
    .digest('base64url')

const isMissing = (error: unknown) =>
  Error.isError(error) && 'code' in error && error.code === 'NoSuchKey'

const isOwnTurn = (message: Pick<AppUIMessage, 'parts' | 'role'>) =>
  message.role === 'user' && !isSqlRun(message) && !isContinue(message)

const mapParts = (
  message: AppUIMessage,
  map: (part: AppMessagePart) => Effect.Effect<AppMessagePart>
) =>
  Effect.all(message.parts.map(map), { concurrency: 'unbounded' }).pipe(
    Effect.map((parts) => ({ ...message, parts }))
  )

const make = Effect.gen(function* makeAttachments() {
  const db = yield* Db
  const config = yield* ApiConfig
  const bucket = new S3Client({
    accessKeyId: config.S3_ACCESS_KEY_ID,
    bucket: config.S3_BUCKET,
    endpoint: config.S3_ENDPOINT,
    region: 'auto',
    secretAccessKey: Redacted.value(config.S3_SECRET_ACCESS_KEY),
  })
  const keyring = parseKeyring(env.ENCRYPTION_SECRET)
  const signingKey = linkKey(keyring.current)
  const openingKeys = keyring.all.map(linkKey)
  // WARN(engine): One copy at a time: an instance has one CPU and little memory, so parallel decodes only slow every turn and risk running out of memory.
  const copying = yield* Semaphore.make(1)

  // WARN(contract): Model copies sit under the chat's prefix, so the purge job deletes them with the file.
  const keysOf = (ref: Ref) =>
    db.query.chats
      .findFirst({
        columns: { createdAt: true, id: true },
        where: { id: { eq: ref.chatId } },
      })
      .pipe(
        Db.orDie,
        Effect.map((chat): Keys | null => {
          if (!chat) {
            return null
          }
          const file = `${chatAttachmentsPrefix(chat)}${ref.id}`
          return { copy: `${file}.model`, file, text: `${file}.txt` }
        })
      )

  const link = (ref: Ref, mediaType: string) => {
    const expires =
      (Math.floor(Date.now() / 1000 / LINK_WEEK_SECONDS) + 3) *
      LINK_WEEK_SECONDS
    // WARN(engine): OpenRouter takes an image link only when its path ends in an image extension.
    return `${config.API_URL}/attachments/${ref.chatId}/${ref.id}.${mediaType.split('/')[1]}?expires=${expires}&sig=${signature(signingKey, ref, expires)}`
  }

  const statOrNull = (key: string) =>
    Effect.tryPromise({
      catch: (error) => error,
      try: () => bucket.file(key).stat(),
    }).pipe(
      Effect.map(({ size, type }) => ({ key, size, type })),
      Effect.catchIf(isMissing, () => Effect.succeed(null)),
      Effect.orDie
    )

  const modelFile = Effect.fn(function* modelFile(ref: Ref, mediaType: string) {
    const keys = yield* keysOf(ref)
    if (!keys) {
      return null
    }
    const isText = mediaType === 'application/pdf'
    const variant = yield* statOrNull(isText ? keys.text : keys.copy)
    if (variant) {
      return { ...variant, isText }
    }
    const file = yield* statOrNull(keys.file)
    return file && { ...file, isText: false }
  })

  const storeModelCopy = Effect.fn(function* storeModelCopy(
    keys: Keys,
    bytes: Buffer,
    mediaType: string
  ) {
    if (mediaType === 'application/pdf') {
      const data = yield* Effect.promise(async (signal) => {
        // WARN(engine): pdf.js parses without yielding, so only a worker can be stopped at the time limit.
        const worker = new Worker(new URL('pdf-text.ts', import.meta.url))
        signal.addEventListener('abort', () => worker.terminate(), {
          once: true,
        })
        const job = { bytes: new Uint8Array(bytes), maxPages: PDF_TEXT.pages }
        // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a Worker, which takes no origin
        worker.postMessage(job)
        const [message] = (await once(worker, 'message', { signal })) as [
          MessageEvent<PdfText>,
        ]
        worker.terminate()
        return message.data
      })
      const length = data?.text.trim().length ?? 0
      if (
        data &&
        length >= data.totalPages * PDF_TEXT.perPage &&
        length <= PDF_TEXT.max
      ) {
        yield* Effect.promise(() =>
          bucket.write(keys.text, data.text, { type: 'text/plain' })
        )
      }
      return
    }
    // WARN(engine): A GIF may be animated, and Bun encodes no GIF.
    if (mediaType === 'image/gif') {
      return
    }
    const image = new Bun.Image(bytes, { maxPixels: MODEL_IMAGE.maxPixels })
    const { height, width } = yield* Effect.promise(() => image.metadata())
    if (Math.max(height, width) <= MODEL_IMAGE.edge) {
      return
    }
    const copy = yield* Effect.promise(() =>
      image
        .resize(MODEL_IMAGE.edge, MODEL_IMAGE.edge, { fit: 'inside' })
        .bytes()
    )
    yield* Effect.promise(() =>
      bucket.write(keys.copy, copy, { type: mediaType })
    )
  })

  const freshFiles = Effect.fn(function* freshFiles(messages: AppUIMessage[]) {
    const candidates = messages
      .filter(isOwnTurn)
      .slice(-FRESH_ATTACHMENTS.turns)
      .toReversed()
      .flatMap((message, age) =>
        message.parts.filter(isFileUIPart).flatMap((part) => {
          const ref = parseAttachmentRef(part.url)
          return ref ? [{ age, part, ref }] : []
        })
      )
    const found = yield* Effect.all(
      candidates.map((candidate) =>
        modelFile(candidate.ref, candidate.part.mediaType).pipe(
          Effect.map((file) => ({ ...candidate, file }))
        )
      ),
      { concurrency: 'unbounded' }
    )
    let bytes = 0
    return new Map(
      found.flatMap(({ age, file, part, ref }) => {
        if (!file || (age > 0 && bytes + file.size > FRESH_ATTACHMENTS.bytes)) {
          return []
        }
        bytes += file.size
        return [[part, { ...file, ref }] as const]
      })
    )
  })

  return {
    exists: Effect.fn(function* exists(ref: Ref) {
      const keys = yield* keysOf(ref)
      return (
        !!keys && (yield* Effect.promise(() => bucket.file(keys.file).exists()))
      )
    }),
    // WARN(security): Only the chat stream and compaction: elsewhere a file must never read as the user's words.
    forModel: Effect.fn(function* forModel(messages: AppUIMessage[]) {
      const fresh = yield* freshFiles(messages)
      return yield* Effect.all(
        messages.map((message) =>
          mapParts(message, (part) =>
            Effect.gen(function* toModelPart() {
              if (!isFileUIPart(part) || !parseAttachmentRef(part.url)) {
                return part
              }
              const name = part.filename ?? 'unnamed'
              const file = fresh.get(part)
              if (!file) {
                return {
                  text: `[File "${name}", ${part.mediaType}, not sent with this request: ask the user to attach it again if you need it]`,
                  type: 'text' as const,
                }
              }
              if (file.isText) {
                const text = yield* Effect.promise(() =>
                  bucket.file(file.key).text()
                )
                return {
                  text: `[File "${name}", the text of a PDF]\n${UNTRUSTED_FILE_NOTE}\n${section('FILE', text)}`,
                  type: 'text' as const,
                }
              }
              if (config.NODE_ENV === 'production') {
                return { ...part, url: link(file.ref, part.mediaType) }
              }
              const bytes = yield* Effect.promise(() =>
                bucket.file(file.key).bytes()
              )
              return {
                ...part,
                url: `data:${part.mediaType};base64,${Buffer.from(bytes).toString('base64')}`,
              }
            })
          )
        ),
        { concurrency: 'unbounded' }
      )
    }),
    // WARN(contract): Checks the signature only; `linked` checks the file is still in the chat.
    isSigned: (ref: Ref, expires = '', signed = '') =>
      Number(expires) > Date.now() / 1000 &&
      openingKeys.some((key) =>
        safeEqual(signed, signature(key, ref, Number(expires)))
      ),
    link,
    // WARN(security): Answers only for a file of the last own turns, the only ones `forModel` links; parts are encrypted, so turns are read a page at a time.
    linked: Effect.fn(function* linked(ref: Ref) {
      const url = attachmentRef(ref)
      let own = 0
      let isInChat = false
      for (
        let offset = 0;
        own < FRESH_ATTACHMENTS.turns;
        offset += LINKED_PAGE
      ) {
        const page = yield* db.query.chatsMessages.findMany({
          columns: { role: true },
          limit: LINKED_PAGE,
          offset,
          orderBy: { createdAt: 'desc', id: 'desc' },
          where: { chatId: { eq: ref.chatId }, role: { eq: 'user' } },
          with: { parts: { columns: { part: true } } },
        })
        const turns = page
          .map(({ parts, role }) => ({
            parts: parts.map(({ part }) => part),
            role,
          }))
          .filter(isOwnTurn)
          .slice(0, FRESH_ATTACHMENTS.turns - own)
        own += turns.length
        isInChat ||= turns.some(({ parts }) =>
          parts.some((part) => part.type === 'file' && part.url === url)
        )
        if (isInChat || page.length < LINKED_PAGE) {
          break
        }
      }
      const keys = isInChat ? yield* keysOf(ref) : null
      if (!keys) {
        return null
      }
      const [copy, original] = yield* Effect.all(
        [statOrNull(keys.copy), statOrNull(keys.file)],
        { concurrency: 'unbounded' }
      )
      const file = original && (copy ?? original)
      if (!file) {
        return null
      }
      const bytes = yield* Effect.promise(() => bucket.file(file.key).bytes())
      return { bytes, type: file.type }
    }),
    read: Effect.fn(function* read(ref: Ref) {
      const keys = yield* keysOf(ref)
      if (!keys) {
        return null
      }
      return yield* Effect.promise(() => bucket.file(keys.file).bytes())
    }),
    // WARN(contract): Call `copy` only once the turn no longer waits on it.
    store: Effect.fn(function* store(chatId: string, message: AppUIMessage) {
      const files: { bytes: Buffer; keys: Keys; mediaType: string }[] = []
      const stored = yield* mapParts(message, (part) =>
        Effect.gen(function* storePart() {
          if (part.type !== 'file' || !part.url.startsWith('data:')) {
            return part
          }
          const ref = { chatId, id: SecureRandom.uuidV7Unsafe() }
          const keys = yield* keysOf(ref)
          if (!keys) {
            return yield* Effect.die(new Error(`Chat ${chatId} not found`))
          }
          const bytes = Buffer.from(
            part.url.slice(part.url.indexOf(',') + 1),
            'base64'
          )
          yield* Effect.promise(() =>
            bucket.write(keys.file, bytes, { type: part.mediaType })
          )
          files.push({ bytes, keys, mediaType: part.mediaType })
          return { ...part, url: attachmentRef(ref) }
        })
      )
      const copy = Effect.all(
        files.map(({ bytes, keys, mediaType }) =>
          copying.withPermits(1)(
            storeModelCopy(keys, bytes, mediaType).pipe(
              Effect.timeout(MODEL_COPY_TIMEOUT_MS),
              Effect.catchCause(() => Effect.void)
            )
          )
        ),
        { discard: true }
      )
      return { copy, message: stored }
    }),
  }
})

export class Attachments extends Context.Service<
  Attachments,
  Effect.Success<typeof make>
>()('chat/Attachments') {
  static readonly layer = Layer.effect(this, make)
}
