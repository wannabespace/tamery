import { Buffer } from 'node:buffer'
import { createHmac, hkdfSync } from 'node:crypto'
import { once } from 'node:events'

import { section } from '@tamery/ai/features/prompt'
import type { AppMessagePart, AppUIMessage } from '@tamery/ai/message'
import { isContinue, isSqlRun } from '@tamery/ai/message'
import { db } from '@tamery/db'
import {
  attachmentRef,
  chatAttachmentsPrefix,
  parseAttachmentRef,
} from '@tamery/shared/attachments'
import { parseKeyring } from '@tamery/shared/crypto-node'
import { UNTRUSTED_FILE_NOTE } from '@tamery/shared/mcp'
import { silently } from '@tamery/shared/utils'
import { isFileUIPart } from 'ai'
import { S3Client } from 'bun'
import { v7 } from 'uuid'

import { env, nodeEnv } from '~/env'
import { safeEqual } from '~/lib/safe-equal'

import type { PdfText } from './pdf-text'

export const FRESH_ATTACHMENTS = { bytes: 10 * 1024 * 1024, turns: 3 } as const

const MODEL_IMAGE = { edge: 1568, maxPixels: 25_000_000 } as const

const PDF_TEXT = { max: 400_000, pages: 300, perPage: 100 } as const

const MODEL_COPY_TIMEOUT_MS = 20_000

// oxlint-disable-next-line tamery/no-comments
// A link stays the same through a week, so the transcript prefix does not change with it.
const LINK_WEEK_SECONDS = 7 * 24 * 60 * 60

const bucket = new S3Client({
  accessKeyId: env.S3_ACCESS_KEY_ID,
  bucket: env.S3_BUCKET,
  endpoint: env.S3_ENDPOINT,
  region: 'auto',
  secretAccessKey: env.S3_SECRET_ACCESS_KEY,
})

interface Ref {
  chatId: string
  id: string
}

// oxlint-disable-next-line tamery/no-comments
// Model copies sit beside the stored file under the chat's prefix, so the purge job deletes them together.
const keysOf = async (ref: Ref) => {
  const chat = await db.query.chats.findFirst({
    columns: { createdAt: true, id: true },
    where: { id: { eq: ref.chatId } },
  })
  if (!chat) {
    return null
  }
  const file = `${chatAttachmentsPrefix(chat)}${ref.id}`
  return { copy: `${file}.model`, file, text: `${file}.txt` }
}
type Keys = NonNullable<Awaited<ReturnType<typeof keysOf>>>

const linkKey = (secret: string) =>
  Buffer.from(hkdfSync('sha256', secret, '', 'tamery/attachment-link/v1', 32))
const keyring = parseKeyring(env.ENCRYPTION_SECRET)
// oxlint-disable-next-line tamery/no-comments
// Signed with the current key, opened under any key of the keyring: a link outlives a rotation until its key is dropped.
const signingKey = linkKey(keyring.current)
const openingKeys = keyring.all.map(linkKey)

const signature = (key: Buffer, ref: Ref, expires: number) =>
  createHmac('sha256', key)
    .update(`${ref.chatId}/${ref.id}/${expires}`)
    .digest('base64url')

export const attachmentLink = (ref: Ref, mediaType: string) => {
  const expires =
    (Math.floor(Date.now() / 1000 / LINK_WEEK_SECONDS) + 3) * LINK_WEEK_SECONDS
  // oxlint-disable-next-line tamery/no-comments
  // OpenRouter takes an image link only when its path ends in an image extension; the AI SDK downloads and inlines any other.
  return `${env.API_URL}/attachments/${ref.chatId}/${ref.id}.${mediaType.split('/')[1]}?expires=${expires}&sig=${signature(signingKey, ref, expires)}`
}

const statOrNull = async (key: string) => {
  try {
    const { size, type } = await bucket.file(key).stat()
    return { key, size, type }
  } catch (error) {
    if (Error.isError(error) && 'code' in error && error.code === 'NoSuchKey') {
      return null
    }
    throw error
  }
}

const modelFile = async (ref: Ref, mediaType: string) => {
  const keys = await keysOf(ref)
  if (!keys) {
    return null
  }
  const variant = await statOrNull(
    mediaType === 'application/pdf' ? keys.text : keys.copy
  )
  if (variant) {
    return { ...variant, isText: mediaType === 'application/pdf' }
  }
  const file = await statOrNull(keys.file)
  return file && { ...file, isText: false }
}

const storeModelCopy = async (
  keys: Keys,
  bytes: Buffer,
  mediaType: string,
  signal: AbortSignal
) => {
  if (mediaType === 'application/pdf') {
    // oxlint-disable-next-line tamery/no-comments
    // pdf.js parses without yielding to the event loop, so only a worker can be stopped at the time limit.
    const worker = new Worker(new URL('pdf-text.ts', import.meta.url))
    signal.addEventListener('abort', () => worker.terminate(), { once: true })
    const job = { bytes: new Uint8Array(bytes), maxPages: PDF_TEXT.pages }
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a Worker, which takes no origin
    worker.postMessage(job)
    const [{ data }] = (await once(worker, 'message', { signal })) as [
      MessageEvent<PdfText>,
    ]
    worker.terminate()
    const length = data?.text.trim().length ?? 0
    if (
      data &&
      length >= data.totalPages * PDF_TEXT.perPage &&
      length <= PDF_TEXT.max
    ) {
      await bucket.write(keys.text, data.text, { type: 'text/plain' })
    }
    return
  }
  // oxlint-disable-next-line tamery/no-comments
  // A GIF may be animated, and Bun encodes no GIF.
  if (mediaType === 'image/gif') {
    return
  }
  const image = new Bun.Image(bytes, { maxPixels: MODEL_IMAGE.maxPixels })
  const { height, width } = await image.metadata()
  if (Math.max(height, width) <= MODEL_IMAGE.edge) {
    return
  }
  const copy = await image
    .resize(MODEL_IMAGE.edge, MODEL_IMAGE.edge, { fit: 'inside' })
    .bytes()
  if (!signal.aborted) {
    await bucket.write(keys.copy, copy, { type: mediaType })
  }
}

const withinTime = async (work: (signal: AbortSignal) => Promise<void>) => {
  const signal = AbortSignal.timeout(MODEL_COPY_TIMEOUT_MS)
  await Promise.race([work(signal), once(signal, 'abort')])
}

// oxlint-disable-next-line tamery/no-comments
// One copy at a time on an instance, across all its requests, so concurrent turns never decode several large files at once.
let copying = Promise.resolve()

const isOwnTurn = (message: AppUIMessage) =>
  message.role === 'user' && !isSqlRun(message) && !isContinue(message)

const freshFiles = async (messages: AppUIMessage[]) => {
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
  const found = await Promise.all(
    candidates.map(async (candidate) => ({
      ...candidate,
      file: await modelFile(candidate.ref, candidate.part.mediaType),
    }))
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
}

const mapParts = async (
  message: AppUIMessage,
  map: (part: AppMessagePart) => Promise<AppMessagePart>
) => ({ ...message, parts: await Promise.all(message.parts.map(map)) })

export const attachments = {
  exists: async (ref: Ref) => {
    const keys = await keysOf(ref)
    return !!keys && bucket.file(keys.file).exists()
  },
  // oxlint-disable-next-line tamery/no-comments
  // Only the chat stream and compaction may call this: everything else reads the stored transcript, where a file is never the user's words.
  forModel: async (messages: AppUIMessage[]) => {
    const fresh = await freshFiles(messages)
    return Promise.all(
      messages.map((message) =>
        mapParts(message, async (part) => {
          if (!isFileUIPart(part) || !parseAttachmentRef(part.url)) {
            return part
          }
          const name = part.filename ?? 'unnamed'
          const file = fresh.get(part)
          if (!file) {
            return {
              text: `[File "${name}", ${part.mediaType}, not sent with this request: ask the user to attach it again if you need it]`,
              type: 'text',
            }
          }
          if (file.isText) {
            return {
              text: `[File "${name}", the text of a PDF]\n${UNTRUSTED_FILE_NOTE}\n${section('FILE', await bucket.file(file.key).text())}`,
              type: 'text',
            }
          }
          if (nodeEnv === 'production') {
            return { ...part, url: attachmentLink(file.ref, part.mediaType) }
          }
          const bytes = await bucket.file(file.key).bytes()
          return {
            ...part,
            url: `data:${part.mediaType};base64,${Buffer.from(bytes).toString('base64')}`,
          }
        })
      )
    )
  },
  // oxlint-disable-next-line tamery/no-comments
  // Whether the file is still in the chat is the caller's to check.
  isSigned: (ref: Ref, expires = '', signed = '') =>
    Number(expires) > Date.now() / 1000 &&
    openingKeys.some((key) =>
      safeEqual(signed, signature(key, ref, Number(expires)))
    ),
  linked: async (ref: Ref) => {
    const keys = await keysOf(ref)
    if (!keys) {
      return null
    }
    const [copy, original] = await Promise.all([
      statOrNull(keys.copy),
      statOrNull(keys.file),
    ])
    const file = original && (copy ?? original)
    return (
      file && { bytes: await bucket.file(file.key).bytes(), type: file.type }
    )
  },
  read: async (ref: Ref) => {
    const keys = await keysOf(ref)
    if (!keys) {
      throw new Error(`Chat ${ref.chatId} not found`)
    }
    return bucket.file(keys.file).bytes()
  },
  // oxlint-disable-next-line tamery/no-comments
  // Call `copy` only once the turn no longer waits on it; until then the file reaches the model as sent.
  store: async (chatId: string, message: AppUIMessage) => {
    const files: { bytes: Buffer; keys: Keys; mediaType: string }[] = []
    const stored = await mapParts(message, async (part) => {
      if (part.type !== 'file' || !part.url.startsWith('data:')) {
        return part
      }
      const ref = { chatId, id: v7() }
      const keys = await keysOf(ref)
      if (!keys) {
        throw new Error(`Chat ${chatId} not found`)
      }
      const bytes = Buffer.from(
        part.url.slice(part.url.indexOf(',') + 1),
        'base64'
      )
      await bucket.write(keys.file, bytes, { type: part.mediaType })
      files.push({ bytes, keys, mediaType: part.mediaType })
      return { ...part, url: attachmentRef(ref) }
    })
    const copy = () => {
      for (const { bytes, keys, mediaType } of files) {
        copying = copying.then(() =>
          silently(() =>
            withinTime((signal) =>
              storeModelCopy(keys, bytes, mediaType, signal)
            )
          )
        )
      }
      return copying
    }
    return { copy, message: stored }
  },
}
