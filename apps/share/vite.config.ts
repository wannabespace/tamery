import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { setupPortlessEnvs } from '@tamery/shared/net/portless-env-node'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'

setupPortlessEnvs({
  VITE_PUBLIC_API_URL: 'api.local.tamery',
  VITE_PUBLIC_MAIN_URL: 'main.local.tamery',
  VITE_PUBLIC_PROXY_URL: 'proxy.local.tamery',
})

export default defineConfig(({ command }) => ({
  plugins: [
    tailwindcss(),
    tanstackStart(),
    nitro({
      preset: 'bun',
      routeRules: {
        '/**': {
          headers: {
            'X-Robots-Tag':
              'noindex, nofollow, noarchive, nosnippet, noimageindex, noai, noimageai',
          },
        },
      },
    }),
    react(),
    babel({
      presets: [reactCompilerPreset()],
    }),
  ],
  resolve: {
    tsconfigPaths: true,
  },
  ssr: {
    // WARN(engine): Build externals load a second React through base-ui's CJS require, and dev's module runner cannot inline CJS React.
    noExternal: command === 'build' ? true : [],
  },
}))
