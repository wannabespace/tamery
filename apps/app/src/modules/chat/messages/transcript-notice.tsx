import { Separator } from '@tamery/ui/components/separator'
import type { ReactNode } from 'react'

export const TranscriptNotice = ({ children }: { children: ReactNode }) => (
  <div className="text-muted-foreground flex items-center gap-3 text-xs not-last:mb-6">
    <Separator aria-hidden className="flex-1" />
    {children}
    <Separator aria-hidden className="flex-1" />
  </div>
)
