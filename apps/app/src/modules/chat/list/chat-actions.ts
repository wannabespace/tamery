import { Effect } from 'effect'

import { getCollections, mutateOffline } from '~/core/collections'
import { removeTabs } from '~/core/tabs/actions'
import type { AiProvider } from '~/core/user/ai-providers'
import { history } from '~/lib/last-location'
import { posthog } from '~/lib/posthog'

import { chatProviderPinsValue, setChatDraft } from '../stores'
import { chatTabId } from '../tab'

export const chatActions = {
  remove: (resourceId: string, chatId: string) => {
    posthog.capture('ai_chat_deleted')
    const isShown =
      decodeURIComponent(history.location.pathname) ===
      `/connection/${resourceId}/${chatTabId(chatId)}`
    // WARN(race): Before navigating, or the resource index redirects back to the still-listed tab.
    removeTabs(resourceId, [chatTabId(chatId)])
    if (isShown) {
      history.push(`/connection/${resourceId}`)
    }
    setChatDraft(chatId, resourceId, '')
    chatProviderPinsValue.set(({ [chatId]: _, ...pins }) => pins)
    void window.electron?.acp.close(chatId)
    const { chatsCollection } = getCollections()
    if (chatsCollection.has(chatId)) {
      mutateOffline(() => chatsCollection.delete(chatId))
    }
  },
  setCompactAt: (chatId: string, compactAt: number | null) => {
    posthog.capture('ai_chat_compact_at_set', { custom: compactAt !== null })
    mutateOffline(() =>
      getCollections().chatsCollection.update(chatId, (draft) => {
        draft.compactAt = compactAt
        draft.updatedAt = new Date()
      })
    )
  },
  pinProvider: (chatId: string, provider: AiProvider | null) =>
    Effect.sync(() => {
      posthog.capture('ai_chat_provider_pinned', {
        kind: provider?.kind ?? null,
        pinned: !!provider,
      })
      chatProviderPinsValue.set(({ [chatId]: _, ...pins }) =>
        provider ? { ...pins, [chatId]: provider.id } : pins
      )
    }),
  togglePin: (chatId: string, pinned: boolean) => {
    posthog.capture('ai_chat_pinned', { pinned })
    mutateOffline(() =>
      getCollections().chatsCollection.update(chatId, (draft) => {
        draft.pinnedAt = pinned ? new Date() : null
        draft.updatedAt = new Date()
      })
    )
  },
}
