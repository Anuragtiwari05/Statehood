// Saves the pictures of the build menu. Needs the dev server: node tools/make-thumbs.mjs [http://localhost:5173/]
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const base = process.argv[2] ?? 'http://localhost:5173/'
const chrome = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const port = 9100 + Math.floor(Math.random() * 800)
const browser = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'thumbs-'))}`, '--no-first-run', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=900,640', `${base}tools/thumbs.html`], { stdio: 'ignore' })
const stop = (code) => {
  browser.kill()
  process.exit(code)
}
setTimeout(() => (console.error('The pictures took too long.'), stop(1)), 50_000)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let page
while (!page) {
  await wait(200)
  page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((all) => all.find((t) => t.type === 'page'), () => null)
}
const socket = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((r) => (socket.onopen = r))
let id = 0
const waiting = new Map()
socket.onmessage = (m) => {
  const d = JSON.parse(m.data)
  if (d.method === 'Runtime.exceptionThrown') console.error(d.params.exceptionDetails.exception?.description)
  waiting.get(d.id)?.(d.result)
}
const send = (method, params = {}) => new Promise((r) => (waiting.set(++id, r), socket.send(JSON.stringify({ id, method, params }))))
const ask = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.value
await send('Runtime.enable')
while ((await ask('document.title')) !== 'done') await wait(200)
mkdirSync('public/thumbs', { recursive: true })
for (const [kind, data] of Object.entries(JSON.parse(await ask('JSON.stringify(pictures)')))) {
  const file = Buffer.from(data.split(',')[1], 'base64')
  writeFileSync(`public/thumbs/${kind}.webp`, file)
  console.log(kind, `${(file.length / 1024).toFixed(1)} KB`)
}
stop(0)
