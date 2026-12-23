import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const LARGEST = 20_000_000
const HERE = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])

/**
 * While the game runs on this computer, it keeps a copy of each country in the folder "saves".
 * A browser can lose its memory. This folder stays. Only this computer can read and write it.
 */
export const keepSaves = () => ({
  name: 'keep-saves',
  apply: 'serve',
  configureServer(server) {
    const folder = join(server.config.root, 'saves')
    const now = join(folder, 'now.json')
    server.middlewares.use('/__save', (req, res) => {
      const answer = (code, text = '') => {
        res.statusCode = code
        res.setHeader('content-type', 'application/json')
        res.setHeader('cache-control', 'no-store')
        res.end(text)
      }
      if (!HERE.has(req.socket.remoteAddress ?? '') || req.headers['sec-fetch-site'] !== 'same-origin') return answer(403)
      const work = async () => {
        if (req.method === 'GET') {
          const { file } = JSON.parse(await readFile(now, 'utf8'))
          return answer(200, await readFile(join(folder, `${Number(file)}.json`), 'utf8'))
        }
        if (req.method === 'DELETE') {
          // The country itself stays in its file.
          await rm(now, { force: true })
          return answer(204)
        }
        if (req.method !== 'POST') return answer(405)
        const parts = []
        let size = 0
        for await (const part of req) {
          size += part.length
          if (size > LARGEST) return answer(413)
          parts.push(part)
        }
        const text = Buffer.concat(parts).toString('utf8')
        const seed = JSON.parse(text).game?.seed
        if (!Number.isInteger(seed)) return answer(400)
        await mkdir(folder, { recursive: true })
        await writeFile(join(folder, `${seed}.new`), text)
        await rename(join(folder, `${seed}.new`), join(folder, `${seed}.json`))
        await writeFile(now, JSON.stringify({ file: seed }))
        answer(204)
      }
      work().catch((e) => answer(e.code === 'ENOENT' ? 404 : 400))
    })
  },
})
