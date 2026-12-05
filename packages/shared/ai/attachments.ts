const SCHEME = 'attachment:'

export const attachmentRef = (ref: { chatId: string; id: string }) =>
  `${SCHEME}${ref.chatId}/${ref.id}`

export const parseAttachmentRef = (url: string) => {
  if (!url.startsWith(SCHEME)) {
    return null
  }
  const [chatId, id] = url.slice(SCHEME.length).split('/')
  return chatId && id ? { chatId, id } : null
}

// WARN(security): Chat ids are client-minted and reusable after a delete, so the creation time keeps old files out of a new chat.
export const chatAttachmentsPrefix = (chat: { createdAt: Date; id: string }) =>
  `chats/${chat.id}/${chat.createdAt.getTime()}/`
