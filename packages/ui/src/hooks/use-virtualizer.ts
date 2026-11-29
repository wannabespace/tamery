import type {
  PartialKeys,
  ReactVirtualizerOptions,
} from '@tanstack/react-virtual'
// oxlint-disable-next-line no-restricted-imports -- the compiler-safe wrapper callers import instead
import { useVirtualizer as useTanstackVirtualizer } from '@tanstack/react-virtual'

export const useVirtualizer = <
  TScrollElement extends Element,
  TItemElement extends Element,
>(
  options: PartialKeys<
    ReactVirtualizerOptions<TScrollElement, TItemElement>,
    'observeElementRect' | 'observeElementOffset' | 'scrollToFn'
  >
) => {
  'use no memo'

  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useTanstackVirtualizer(options)
  const virtualItems = virtualizer.getVirtualItems()

  return {
    measure: virtualizer.measure,
    measureElement: virtualizer.measureElement,
    range: virtualizer.range,
    scrollToIndex: virtualizer.scrollToIndex,
    totalSize: virtualizer.getTotalSize(),
    virtualItems,
  }
}
