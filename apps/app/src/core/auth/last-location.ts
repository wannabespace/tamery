import { createBrowserHistory, createHashHistory } from '@tanstack/react-router'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

import { LAST_LOCATION_KEY } from '../storage/keys'

export const history =
  import.meta.env.VITE_TEST || !window.electron
    ? createBrowserHistory()
    : createHashHistory()

export const isAuthLocation = () =>
  history.location.pathname.startsWith('/auth')

export const lastLocationStorageValue = createWebStorageValue({
  defaultValue: null,
  key: LAST_LOCATION_KEY,
  schema: z.string().nullable(),
  type: 'localStorage',
})
