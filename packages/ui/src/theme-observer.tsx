import { THEME_STORAGE_KEY } from './theme-store'
import { FunctionOnce } from './utils/function-once'

export type { ResolvedTheme, Theme } from './theme-store'

export const ThemeObserver = () => (
  <FunctionOnce param={THEME_STORAGE_KEY}>
    {(key) => {
      const theme: string | null = localStorage.getItem(key)

      if (
        theme === 'dark' ||
        ((theme === null || theme === 'system') &&
          window.matchMedia('(prefers-color-scheme: dark)').matches)
      ) {
        document.documentElement.classList.add('dark')
      }
    }}
  </FunctionOnce>
)
