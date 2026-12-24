import { getRequestListener } from '@hono/node-server'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { createApp } from './src/server/app.ts'
import { nodeDisk } from './src/server/nodeDisk.ts'
import { NoteStore } from './src/store/store.ts'

/** Serves the notes API from the development server, so `npm start` is one process. Editing server code restarts it. */
const notesApi: Plugin = {
  name: 'notes-api',
  configureServer(server) {
    const store = new NoteStore(nodeDisk, resolve(process.env.NOTES_DIR ?? 'notes'))
    const listener = getRequestListener(createApp(store).fetch)
    server.middlewares.use((req, res, next) =>
      req.url?.startsWith('/api/') ? void listener(req, res) : next())
  },
}

/** The app may only run its own code, and may only talk to GitHub. */
const POLICY = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' blob: data:",
  "font-src 'self' data:", "connect-src 'self' https://api.github.com", "object-src 'none'", "base-uri 'self'", "form-action 'none'",
].join('; ')

/** Makes the build installable on a phone and usable offline. */
const phoneApp: Plugin = {
  name: 'phone-app',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY }, injectTo: 'head-prepend' },
    { tag: 'link', attrs: { rel: 'manifest', href: './manifest.webmanifest' }, injectTo: 'head' },
  ],
  generateBundle: {
    order: 'post',
    handler(_, bundle) {
      this.emitFile({
        type: 'asset', fileName: 'manifest.webmanifest',
        source: JSON.stringify({
          name: 'Jot It', short_name: 'Jot It', start_url: './', scope: './', display: 'standalone',
          background_color: '#ffffff', theme_color: '#dbe4ee',
          icons: [192, 512].map((n) => ({ src: `icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any maskable' })),
        }),
      })
      // Phones all read woff2, so the older copies of the math fonts are left online.
      const built = Object.values(bundle).filter((f) => !/\.(?:woff|ttf|map)$/.test(f.fileName))
      const hash = createHash('sha256')
      for (const f of built) hash.update(f.fileName).update(f.type === 'chunk' ? f.code : f.source)
      const icons = readdirSync('public')
      for (const icon of icons) hash.update(readFileSync(`public/${icon}`))
      const files = [...new Set([...built.map((f) => f.fileName), ...icons, 'index.html', 'manifest.webmanifest'])].map((f) => `./${f}`)
      this.emitFile({
        type: 'asset', fileName: 'sw.js',
        source: readFileSync('src/web/sw.js', 'utf8')
          .replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files)),
      })
    },
  },
}

export default defineConfig(({ mode }) => {
  const phone = mode === 'phone'
  return {
    base: phone ? './' : '/',
    define: { 'import.meta.env.VITE_PHONE': JSON.stringify(phone) },
    plugins: [react(), phone ? phoneApp : notesApi],
    build: { outDir: phone ? 'dist/phone' : 'dist/computer', chunkSizeWarningLimit: 1500 },
    // A fixed port: the app should always be at the address you bookmarked.
    server: { host: '127.0.0.1', port: Number(process.env.PORT ?? 4321), strictPort: true, watch: { ignored: ['**/notes/**'] } },
  }
})
