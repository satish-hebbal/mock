import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { resolve, sep } from 'node:path'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

/*
 * rfrnc in dev.
 *
 * rfrnc is its own page (rfrnc.html) so the reference library never pulls in
 * the editor and the editor never pays for it. Vite's SPA fallback would hand
 * /rfrnc to index.html, so its routes are pointed at the right page here, as
 * vercel.json does in production.
 *
 * The videos are not in public/: in production they come from jsDelivr, and
 * in dev they are streamed straight out of the local Open UI checkout so
 * nothing has to go over the network. Range requests are honoured because a
 * <video> will not seek without them.
 */
function rfrncDev(): Plugin {
  const library = resolve(import.meta.dirname, 'assets-src/open-ui/library')
  return {
    name: 'rfrnc-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://x')
        if (/^\/rfrnc(\/(?!t\/|index\.json|details\.json)[^.]*)?\/?$/i.test(url.pathname)) {
          req.url = '/rfrnc.html' + url.search
          return next()
        }
        if (!url.pathname.startsWith('/rfrnc-media/')) return next()
        const file = resolve(library, decodeURIComponent(url.pathname.slice('/rfrnc-media/'.length)))
        if (!file.startsWith(library + sep) || !existsSync(file)) {
          res.statusCode = 404
          return res.end()
        }
        const size = statSync(file).size
        const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '')
        let start = 0
        let end = size - 1
        if (m) {
          start = m[1] ? Number(m[1]) : size - Number(m[2])
          end = m[1] && m[2] ? Math.min(Number(m[2]), end) : end
          if (start > end) {
            res.statusCode = 416
            return res.end()
          }
          res.statusCode = 206
          res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`)
        }
        res.setHeader('Accept-Ranges', 'bytes')
        res.setHeader('Content-Length', end - start + 1)
        res.setHeader('Content-Type', file.endsWith('.mp4') ? 'video/mp4' : 'application/octet-stream')
        res.setHeader('Cache-Control', 'public, max-age=3600')
        createReadStream(file, { start, end }).pipe(res)
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), rfrncDev()],
  // .riv is not a Vite asset type by default; without this the mascot import
  // would be handed to the JS pipeline instead of emitted as a file.
  assetsInclude: ['**/*.riv'],
  // the home page shows it under the name; package.json is the one place it is set
  define: { __APP_VERSION__: JSON.stringify(version) },
  server: {
    port: 3000,
    // assets-src holds gigabytes of raw sources (the Open UI checkout alone is
    // ~14k files); none of it is source code, and watching it slows startup
    watch: { ignored: ['**/assets-src/**'] },
  },
  build: {
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        rfrnc: resolve(import.meta.dirname, 'rfrnc.html'),
      },
    },
  },
})
