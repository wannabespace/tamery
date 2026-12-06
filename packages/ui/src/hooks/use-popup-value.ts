import { useState } from 'react'

const identity = (value: unknown) => value

export const usePopupValue = <T>(
  value: T | null,
  getKey: (value: T) => unknown = identity
) => {
  const [latched, setLatched] = useState(value)
  if (
    value !== null &&
    (latched === null || getKey(value) !== getKey(latched))
  ) {
    setLatched(value)
  }

  return {
    onOpenChangeComplete: (open: boolean) => {
      if (!open) {
        setLatched(null)
      }
    },
    open: value !== null,
    shown: value ?? latched,
  }
}
