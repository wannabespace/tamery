import { createFileRoute } from '@tanstack/react-router'

import { homeHead } from './-home-head'
import { HomePage } from './-home-page'

export const Route = createFileRoute('/_layout/home')({
  component: HomePage,
  head: homeHead,
})
