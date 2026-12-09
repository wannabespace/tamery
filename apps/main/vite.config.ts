import mdx from '@mdx-js/rollup'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { setupPortlessEnvs } from '@tamery/shared/net/portless-env-node'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import { physical, rootRoute } from '@tanstack/virtual-file-routes'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import remarkGfm from 'remark-gfm'
import { defineConfig } from 'vite'

setupPortlessEnvs({
  VITE_PUBLIC_API_URL: 'api.local.tamery',
  VITE_PUBLIC_SHARE_URL: 'share.local.tamery',
  VITE_PUBLIC_WEB_URL: 'app.local.tamery',
})

export default defineConfig(({ command }) => ({
  plugins: [
    // WARN(engine): `include` keeps it off `.md?raw` imports (the legal pages), which it would compile into components.
    {
      enforce: 'pre',
      ...mdx({ include: /\.mdx$/u, remarkPlugins: [remarkGfm] }),
    },
    tailwindcss(),
    tanstackStart({
      router: {
        virtualRouteConfig: rootRoute('__root.tsx', [
          physical('', '.'),
          physical('', '../modules/blog/routes'),
          physical('', '../modules/deep-link/routes'),
          physical('', '../modules/legal/routes'),
          physical('', '../modules/releases/routes'),
        ]),
      },
    }),
    // WARN(engine): Without `!unwasm` Nitro hands Takumi its WebAssembly build instead of the native binding.
    nitro({ exportConditions: ['!unwasm'], preset: 'bun' }),
    react(),
    babel({
      presets: [reactCompilerPreset()],
    }),
  ],
  resolve: {
    tsconfigPaths: true,
  },
  ssr: {
    // WARN(engine): Takumi's native addon cannot be inlined, so Nitro resolves it from node_modules.
    external: ['takumi-js'],
    // WARN(engine): Build externals load a second React through base-ui's CJS require, and dev's module runner cannot inline CJS React.
    noExternal: command === 'build' ? true : [],
  },
}))
