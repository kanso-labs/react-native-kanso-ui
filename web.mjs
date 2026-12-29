import { createServer } from 'node:http'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { chromium } from 'playwright'
const MIME = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }
const serve = (root, port) => createServer((q, s) => {
  try { const p = decodeURIComponent(q.url.split('?')[0]); const b = readFileSync(join(root, p === '/' ? 'index.html' : p)); s.writeHead(200, { 'content-type': MIME[extname(p)] ?? 'application/octet-stream' }); s.end(b) } catch { s.writeHead(404); s.end() }
}).listen(port)
serve('sb-main', 7001); serve('sb-now', 7002)
mkdirSync('web-out', { recursive: true })
const ids = Object.values(JSON.parse(readFileSync('sb-main/index.json', 'utf8')).entries).filter((e) => /AppBar|^Theming.(Light|Dark)/.test(e.title) && e.type === 'story').map((e) => e.id)
const now = Object.values(JSON.parse(readFileSync('sb-now/index.json', 'utf8')).entries).filter((e) => /AppBar/.test(e.title) && e.type === 'story').map((e) => e.id)
console.log(ids.length, 'stories on main', now.length, 'now; new:', now.filter((i) => !ids.includes(i)).join(' '))
const b = await chromium.launch()
let n = 0, off = 0
const seen = async (port, id, opts, theme) => {
  const c = await b.newContext({ viewport: { width: 420, height: 800 }, ...opts }); const p = await c.newPage()
  await p.goto(`http://127.0.0.1:${port}/iframe.html?id=${id}&viewMode=story&globals=theme:${theme}`); await p.waitForTimeout(1200); await p.evaluate(() => document.fonts.ready)
  const out = []
  for (const y of [0, 10, 20, 26, 32, 40, 50, 64, 300, 30, 0]) {
    await p.evaluate((to) => { for (const e of document.querySelectorAll('*')) { const o = getComputedStyle(e).overflowY; if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight + 4) e.scrollTop = to } }, y)
    await p.waitForTimeout(500); out.push([y, await p.screenshot()])
  }
  await c.close(); return out
}
for (const id of ids) for (const [name, opts, theme] of [['light', {}, 'light'], ['dark', {}, 'dark'], ['x2', { deviceScaleFactor: 2 }, 'light'], ['reduced', { reducedMotion: 'reduce' }, 'light']]) {
  const [x, y] = [await seen(7001, id, opts, theme), await seen(7002, id, opts, theme)]
  x.forEach(([at, shot], i) => { n += 1; if (!shot.equals(y[i][1])) { off += 1; console.log('DIFFERS', id, name, at); writeFileSync(`web-out/${id}-${name}-${at}-main.png`, shot); writeFileSync(`web-out/${id}-${name}-${at}-now.png`, y[i][1]) } })
}
console.log(n, 'pairs', off, 'differ')
const html = async (port, id) => { const p = await b.newPage(); await p.goto(`http://127.0.0.1:${port}/iframe.html?id=${id}&viewMode=story&globals=theme:light`); await p.waitForTimeout(1200); const h = await p.evaluate(() => document.querySelector('#storybook-root').outerHTML); await p.close(); return h }
let same = 0; for (const id of ids) { const [x, y] = [await html(7001, id), await html(7002, id)]; if (x === y) same += 1; else { console.log('TREE DIFFERS', id); writeFileSync(`web-out/${id}-main.html`, x); writeFileSync(`web-out/${id}-now.html`, y) } }
console.log('trees', ids.length, 'same', same)
for (const size of ['md', 'lg']) for (const left of [9, 33, 45, 51, 69, 87, 105, 300]) for (const [name, port] of [['main', 7001], ['now', 7002]]) {
  const p = await b.newPage({ viewport: { width: 420, height: 800 } })
  await p.goto(`http://127.0.0.1:${port}/iframe.html?id=navigation-probe--shorter&viewMode=story&args=left:!hex(0);size:${size}`.replace('left:!hex(0)', `left:${left}`)); await p.waitForTimeout(900)
  const top = () => p.evaluate(() => Math.round(document.querySelector('[data-testid=page]').scrollTop * 10) / 10)
  await p.evaluate(() => { document.querySelector('[data-testid=page]').scrollTop = 400 }); await p.waitForTimeout(300)
  await p.click('[data-testid=shorten]'); const o = []; for (let i = 0; i < 12; i++) { o.push(await top()); await p.waitForTimeout(80) }
  await p.waitForTimeout(700); console.log('SHORTER', size, left, name, 'rests', await top(), o.join(' ')); await p.close()
}
await b.close(); process.exit(0)
