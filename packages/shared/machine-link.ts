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
import { SecureRandom } from 'effect/crypto'

import { challenge } from './auth/challenge'
import { base64ToBytes, bytesToBase64 } from './crypto/base64'

/** WARN(security): The Host of a relayed request; the machine answers it as `machineLinkOrigin`, never as an address a browser could open. */
export const MACHINE_LINK_HOST = 'link.tamery.invalid'

export const machineLinkOrigin = (machineId: string) =>
  `tamery-link://${machineId}`

const INFO = utf8ToBytes('tamery machine link v1')
const NONCE_LENGTH = 24
const REQUEST_WINDOW_MS = 120_000

export interface LinkKeyPair {
  publicKey: Uint8Array
  secretKey: Uint8Array
}

export interface LinkRequest {
  ephemeralKey: string
  relayId: string
  sealed: string
}

export interface LinkFrame {
  data: string
  end: boolean
  seq: number
}

interface SealedRequest {
  body: string | null
  headers: [string, string][]
  method: string
  path: string
  sentAt: number
}

const deriveKeys = (
  shared: Uint8Array,
  ephemeralKey: Uint8Array,
  machineKey: Uint8Array
) => {
  const keys = hkdf(
    sha256,
    shared,
    concatBytes(ephemeralKey, machineKey),
    INFO,
    64
  )
  return { request: keys.subarray(0, 32), response: keys.subarray(32) }
}

// WARN(security): The relay id, direction, position and end are authenticated, so the relay can neither reorder, cut, nor move a frame to another exchange.
const frameAad = (
  relayId: string,
  direction: 'request' | 'response',
  seq: number,
  end: boolean
) => utf8ToBytes(`${relayId}:${direction}:${seq}:${end ? 1 : 0}`)

const seal = (key: Uint8Array, aad: Uint8Array, data: Uint8Array) => {
  const nonce = randomBytes(NONCE_LENGTH)
  return bytesToBase64(
    concatBytes(nonce, xchacha20poly1305(key, nonce, aad).encrypt(data))
  )
}

const open = (key: Uint8Array, aad: Uint8Array, sealed: string) => {
  const bytes = base64ToBytes(sealed)
  return xchacha20poly1305(key, bytes.subarray(0, NONCE_LENGTH), aad).decrypt(
    bytes.subarray(NONCE_LENGTH)
  )
}

const decodeJson = <T>(bytes: Uint8Array) =>
  JSON.parse(new TextDecoder().decode(bytes)) as T

const STRIPPED_HEADERS = new Set(['connection', 'content-length', 'host'])

export const machineLink = {
  /** WARN(security): Shown by the machine and the browser at pairing: a key the relay swapped gives each side another code. */
  code: (browserNonce: string, machineKey: Uint8Array) =>
    challenge.getUserCode(
      bytesToHex(sha256(concatBytes(utf8ToBytes(browserNonce), machineKey)))
    ),
  decodeKey: base64ToBytes,
  encodeKey: bytesToBase64,
  keyPair: (): LinkKeyPair => {
    const secretKey = x25519.utils.randomSecretKey()
    return { publicKey: x25519.getPublicKey(secretKey), secretKey }
  },
}

export const createLinkFetch =
  ({
    machineKey,
    relay,
  }: {
    machineKey: Uint8Array
    relay: (
      request: LinkRequest,
      signal: AbortSignal
    ) => AsyncIterable<LinkFrame>
  }) =>
  async (input: Request | URL | string, init?: RequestInit) => {
    const request = new Request(input, init)
    const ephemeralSecret = x25519.utils.randomSecretKey()
    const ephemeralKey = x25519.getPublicKey(ephemeralSecret)
    const keys = deriveKeys(
      x25519.getSharedSecret(ephemeralSecret, machineKey),
      ephemeralKey,
      machineKey
    )
    const relayId = SecureRandom.uuidV7Unsafe()
    const url = new URL(request.url)
    const sealedRequest: SealedRequest = {
      body: request.body ? await request.text() : null,
      headers: [...request.headers].filter(
        ([name]) => !STRIPPED_HEADERS.has(name.toLowerCase())
      ),
      method: request.method,
      path: `${url.pathname}${url.search}`,
      sentAt: Date.now(),
    }
    const frames = relay(
      {
        ephemeralKey: bytesToBase64(ephemeralKey),
        relayId,
        sealed: seal(
          keys.request,
          frameAad(relayId, 'request', 0, true),
          utf8ToBytes(JSON.stringify(sealedRequest))
        ),
      },
      request.signal
    )[Symbol.asyncIterator]()
    const early = new Map<number, LinkFrame>()
    let seq = 0
    const readFrame = async (): Promise<{ data: Uint8Array; end: boolean }> => {
      const frame = early.get(seq)
      if (!frame) {
        const read = await frames.next()
        if (read.done === true) {
          throw new Error('The machine stopped answering partway.')
        }
        early.set(read.value.seq, read.value)
        return readFrame()
      }
      early.delete(seq)
      const data = open(
        keys.response,
        frameAad(relayId, 'response', seq, frame.end),
        frame.data
      )
      seq += 1
      return { data, end: frame.end }
    }
    const head = await readFrame()
    const { headers, status } = decodeJson<{
      headers: [string, string][]
      status: number
    }>(head.data)
    const body = head.end
      ? null
      : new ReadableStream<Uint8Array>({
          cancel: async () => {
            await frames.return?.()
          },
          pull: async (controller) => {
            const frame = await readFrame()
            if (frame.data.byteLength > 0) {
              controller.enqueue(frame.data)
            }
            if (frame.end) {
              controller.close()
            }
          },
        })
    return new Response(body, { headers, status })
  }

export const createLinkAnswerer = ({
  answer,
  keyPair,
  now = Date.now,
}: {
  answer: (request: Request) => Promise<Response>
  keyPair: LinkKeyPair
  now?: () => number
}) => {
  const seen = new Map<string, number>()
  return async (
    request: LinkRequest,
    push: (frame: LinkFrame) => Promise<void>,
    signal: AbortSignal
  ) => {
    const ephemeralKey = base64ToBytes(request.ephemeralKey)
    const keys = deriveKeys(
      x25519.getSharedSecret(keyPair.secretKey, ephemeralKey),
      ephemeralKey,
      keyPair.publicKey
    )
    const opened = decodeJson<SealedRequest>(
      open(
        keys.request,
        frameAad(request.relayId, 'request', 0, true),
        request.sealed
      )
    )
    const at = now()
    for (const [key, expires] of seen) {
      if (expires < at) {
        seen.delete(key)
      }
    }
    // WARN(security): Without this the relay could send a sealed request again and run its statement twice.
    if (
      Math.abs(at - opened.sentAt) > REQUEST_WINDOW_MS ||
      seen.has(request.ephemeralKey)
    ) {
      throw new Error('Refused a relayed request that was late or repeated.')
    }
    seen.set(request.ephemeralKey, at + REQUEST_WINDOW_MS * 2)
    const headers = new Headers(
      opened.headers.filter(
        ([name]) => !STRIPPED_HEADERS.has(name.toLowerCase())
      )
    )
    headers.set('host', MACHINE_LINK_HOST)
    const response = await answer(
      new Request(`http://${MACHINE_LINK_HOST}${opened.path}`, {
        body: opened.body,
        headers,
        method: opened.method,
        signal,
      })
    )
    let seq = 0
    const send = (data: Uint8Array, end: boolean) => {
      const frame = {
        data: seal(
          keys.response,
          frameAad(request.relayId, 'response', seq, end),
          data
        ),
        end,
        seq,
      }
      seq += 1
      return push(frame)
    }
    const head = utf8ToBytes(
      JSON.stringify({
        headers: [...response.headers],
        status: response.status,
      })
    )
    if (!response.body) {
      await send(head, true)
      return
    }
    await send(head, false)
    for await (const chunk of response.body) {
      await send(chunk, false)
    }
    await send(new Uint8Array(), true)
  }
}
