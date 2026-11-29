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

// oxlint-disable-next-line tamery/no-comments
// Chat ids are client-minted and reusable after a delete, so the server-set creation time keeps a new chat and the old files apart.
export const chatAttachmentsPrefix = (chat: { createdAt: Date; id: string }) =>
  `chats/${chat.id}/${chat.createdAt.getTime()}/`
