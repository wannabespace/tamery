// WARN(sync): Sync with apps/app's connection workspace chrome.

import { AnimatePresence, motion } from 'motion/react'
import { useRef, useState } from 'react'

import { posthog } from '~/core/posthog'

import { useLoop } from '../use-loop'
import { ChatTab } from './chat-tab'
import { Grid } from './grid'
import { Navigator } from './navigator'
import type { ShowcaseTab } from './playback'
import { FRAME_MS, FRAMES, REST_FRAME } from './playback'
import { Schema } from './schema'
import { TabBar } from './tab-bar'
import { TitleBar } from './title-bar'
import { Toolbar } from './toolbar'

export const Showcase = () => {
  const ref = useRef<HTMLElement>(null)
  const looped = useLoop(ref, FRAME_MS)
  const [picked, setPicked] = useState<number | null>(null)
  const frame = FRAMES[picked ?? looped ?? 0] ?? REST_FRAME
  const chatTitle = frame.conversation.title

  const pick = (tab: ShowcaseTab) => {
    setPicked(
      FRAMES.findIndex(
        (held) =>
          held.conversation === frame.conversation &&
          held.tab === tab &&
          held.result
      )
    )
    posthog.capture('showcase_tab_switched', { tab })
  }

  return (
    <figure ref={ref} className="w-full min-w-5xl">
      <figcaption className="sr-only">
        Tamery switching between its tabs: the AI chat answering a question
        about the data with its SQL and rows, an orders table filtered through a
        foreign key with an unsaved edit, and the schema diagram.
      </figcaption>
      <div className="bg-body ring-foreground/4 flex h-150 flex-col overflow-hidden rounded-2xl mask-b-from-90% shadow-2xl ring select-none sm:h-164">
        <TitleBar />
        <div className="flex min-h-0 flex-1 p-2">
          <Navigator tab={frame.tab} chatTitle={chatTitle} />
          <div className="bg-background ring-foreground/4 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl ring">
            <TabBar tab={frame.tab} chatTitle={chatTitle} onPick={pick} />
            <AnimatePresence initial={false} mode="popLayout">
              <motion.div
                key={frame.tab}
                inert
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="flex min-h-0 flex-1 flex-col"
              >
                {frame.tab === 'table' && (
                  <>
                    <Toolbar />
                    <Grid />
                  </>
                )}
                {frame.tab === 'schema' && <Schema />}
                {frame.tab === 'chat' && <ChatTab frame={frame} />}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </figure>
  )
}
