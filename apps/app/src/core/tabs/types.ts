import type { IconSvgElement } from '@hugeicons/react'
import type { Dialect } from '@tamery/shared/enums/connection-type'
import type { ReactNode } from 'react'
import { z } from 'zod'

import type { Connection, ConnectionResource } from '~/core/connection/sync'

export const connectionTabType = z.object({
  id: z.string(),
  preview: z.boolean().optional(),
  title: z.string().optional(),
})

export type ConnectionTab = z.infer<typeof connectionTabType>

/* oxlint-disable typescript/method-signature-style -- method parameters are bivariant, so a kind or view typed with its own params still fits TabKind[] / TabView */
export interface TabKind<Params = unknown> {
  available?(params: Params, dialect: Dialect): boolean
  fullTitle?(params: Params): string
  icon(params: Params): IconSvgElement
  label?(params: Params, siblings: Params[]): string
  match(id: string, resourceId: string): Params | null
  onActivate?(resourceId: string, params: Params): void
  onClose?(resourceId: string, id: string): void
  onRename?(resourceId: string, from: Params, to: Params): void
  title(params: Params): string
  type: string
}

export interface TabContext {
  connection: Connection
  connectionResource: ConnectionResource
}

export interface TabView<Params = unknown> {
  Content(props: { id: string; params: Params }): ReactNode
  // WARN(contract): The route awaits a returned promise behind a spinner: return one only for local data, never a database query.
  load?(
    context: TabContext & { params: Params; search: TabSearch }
  ): Promise<void> | void
  prefetch?(connectionResource: ConnectionResource, params: Params): void
  Refresh?(props: { params: Params }): ReactNode
  renameTitle?(params: Params, title: string): boolean
}
/* oxlint-enable typescript/method-signature-style */

export const tabSearchType = z.object({
  create: z.string().optional(),
  open: z.string().optional(),
  schema: z.string().optional(),
})

type TabSearch = z.infer<typeof tabSearchType>

export interface SchemaItem {
  available?: (dialect: Dialect) => boolean
  icon: IconSvgElement
  label: string
  tabId: string
}
