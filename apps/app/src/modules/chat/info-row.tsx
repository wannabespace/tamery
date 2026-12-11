import type { ReactNode } from 'react'

export const InfoRow = ({
  children,
  label,
}: {
  children: ReactNode
  label: ReactNode
}) => (
  <div className="flex h-5 items-center justify-between gap-3">
    <span className="text-muted-foreground shrink-0">{label}</span>
    {children}
  </div>
)
