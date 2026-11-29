import { motion } from 'motion/react'
import type { Variants } from 'motion/react'

// oxlint-disable-next-line tamery/no-comments
// An untyped character must take no width, so a trailing caret follows the typed text.
const typeIn = (delay: number): Variants => ({
  hidden: { display: 'none' },
  shown: { display: 'inline', transition: { delay } },
})

export const Typed = ({
  at,
  step,
  text,
}: {
  at: number
  step: number
  text: string
}) =>
  [...text].map((char, index) => (
    <motion.span key={index} variants={typeIn(at + index * step)}>
      {char}
    </motion.span>
  ))
