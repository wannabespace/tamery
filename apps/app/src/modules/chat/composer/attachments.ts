import { CHAT_LIMITS } from '@tamery/ai/limits'
import { bytesToBase64 } from '@tamery/shared/crypto/base64'
import type { FileUIPart } from 'ai'

export const ATTACHMENT_ACCEPT = [...CHAT_LIMITS.attachmentTypes].join(',')

const toPart = async (file: File): Promise<FileUIPart> => ({
  filename: file.name,
  mediaType: file.type,
  type: 'file',
  url: `data:${file.type};base64,${bytesToBase64(new Uint8Array(await file.arrayBuffer()))}`,
})

export const readAttachments = async (files: File[], attached: number) => {
  const fitting = files.filter(
    (file) =>
      CHAT_LIMITS.attachmentTypes.has(file.type) &&
      file.size <= CHAT_LIMITS.attachmentBytes
  )
  const room = Math.max(0, CHAT_LIMITS.attachments - attached)
  const read = await Promise.allSettled(fitting.slice(0, room).map(toPart))
  const parts = read.flatMap((result) =>
    result.status === 'fulfilled' ? [result.value] : []
  )
  if (fitting.length < files.length) {
    return { parts, problem: 'Only images and PDFs up to 5 MB can be attached' }
  }
  if (fitting.length > room) {
    return {
      parts,
      problem: `A message takes up to ${CHAT_LIMITS.attachments} files`,
    }
  }
  return {
    parts,
    problem: parts.length < read.length ? "Some files couldn't be read" : null,
  }
}
