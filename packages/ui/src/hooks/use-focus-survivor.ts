import { useEffect, useRef } from 'react'

const getName = (element: Element) =>
  element.getAttribute('aria-label') ?? element.textContent

const getSurvivors = (opener: Element | null) => {
  const root = opener?.closest<HTMLElement>('[tabindex="-1"]')
  if (!(opener instanceof HTMLElement && root)) {
    return []
  }
  const peers = [...root.querySelectorAll<HTMLElement>(opener.tagName)].filter(
    (peer) => getName(peer) === getName(opener)
  )
  const index = peers.indexOf(opener)
  return [
    ...peers.slice(index + 1),
    ...peers.slice(0, index).toReversed(),
    root,
  ]
}

const findConnected = (elements: HTMLElement[]) =>
  elements.find((element) => element.isConnected)

export const useFocusSurvivor = () => {
  const opener = useRef<Element | null>(null)
  const survivors = useRef<HTMLElement[]>([])

  useEffect(
    () => () => {
      if (
        document.activeElement === document.body &&
        opener.current &&
        !opener.current.isConnected
      ) {
        findConnected(survivors.current)?.focus({ preventScroll: true })
      }
    },
    []
  )

  return {
    capture: (popup: HTMLElement | null) => {
      if (popup && !popup.contains(document.activeElement)) {
        opener.current = document.activeElement
        survivors.current = getSurvivors(document.activeElement)
      }
    },
    getSurvivor: () => findConnected(survivors.current),
  }
}
