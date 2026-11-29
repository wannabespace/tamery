import type { IconSvgElement } from '@hugeicons/react'
import type * as React from 'react'
import { createContext } from 'react'

export type ColumnAlign = 'start' | 'center' | 'right'

export interface ResponseSlots {
  inlineCodeAction?: (text: string) => {
    icon: IconSvgElement
    render: (button: React.ReactElement) => React.ReactNode
  } | null
  linkPreview?: boolean
  table?: (table: {
    aligns: ColumnAlign[]
    columns: string[]
    rows: string[][]
  }) => React.ReactNode
}

// oxlint-disable-next-line tamery/no-comments
// A context, not per-render `components`: Streamdown remounts blocks whose component identity changes, losing collapsed states each chunk.
export const ResponseSlotsContext = createContext<ResponseSlots>({})
