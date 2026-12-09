import { createMediaQuery } from 'seitu/web'

// WARN(sync): Tailwind's `md` breakpoint, which the `max-md:` classes of the same layout use.
export const mobileLayoutQuery = createMediaQuery({
  query: '(max-width: 767px)',
})

export const coarsePointerQuery = createMediaQuery({
  query: '(pointer: coarse)',
})
