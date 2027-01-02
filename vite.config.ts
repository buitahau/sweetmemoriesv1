import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vitest/config'

// The Worker preset is build-only: under `pnpm dev` it leaves SSR output stale
// after edits, so dev uses the default Nitro dev server.
export default defineConfig(({ command }) => ({
  server: { port: 3000 },
  // css-tree's ESM entry calls createRequire() at load time (data, data-patch, version),
  // which throws on Workers. Its prebuilt single-file bundle has no such calls.
  resolve: {
    tsconfigPaths: true,
    alias: [{ find: /^css-tree$/, replacement: 'css-tree/dist/csstree.esm' }],
  },
  plugins: [
    tanstackStart(),
    nitro(command === 'build' ? { preset: 'cloudflare-module' } : {}),
    viteReact(),
    tailwindcss(),
  ],
  test: { environment: 'node', include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'] },
}))
