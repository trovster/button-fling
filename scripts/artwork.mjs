// Takes the icons and the social card from the running game: npm run artwork [-- URL]. See docs/artwork.md.
// Needs `npm run dev` running (default http://localhost:5173/), Playwright's headless Chromium or Chrome, and playwright-core (npx fetches it).
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..'), URL_ = process.argv[2] ?? 'http://localhost:5173/'
const cache = join(homedir(), 'Library/Caches/ms-playwright')
const BIN = [process.env.CHROME_BIN, ...(existsSync(cache) ? readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).map(d => join(cache, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell')) : []), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p))
if (!BIN) throw new Error('No Chrome found: set CHROME_BIN')
const profile = mkdtempSync(join(tmpdir(), 'artwork-')), portFile = join(profile, 'DevToolsActivePort')
const chrome = spawn(BIN, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: 'ignore' })
const sleep = ms => new Promise(r => setTimeout(r, ms))

try {
  for (let t = 0; !existsSync(portFile) || !readFileSync(portFile, 'utf8').includes('\n'); t++) { if (t > 100) throw new Error('Chrome did not start'); await sleep(100) }
  const port = readFileSync(portFile, 'utf8').split('\n')[0]
  const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page')
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
  let id = 0
  const pending = new Map()
  ws.onmessage = ({ data }) => { const m = JSON.parse(data), call = pending.get(m.id); if (!call) return; pending.delete(m.id); m.error ? call.rej(new Error(m.error.message)) : call.res(m.result) }
  const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; pending.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })) })
  const run = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  const open = async (query, width, height, scale) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false })
    await send('Page.navigate', { url: URL_ + query })
    await sleep(500)
    for (let t = 0; !(await run(`!!window.game && !!document.querySelector('#splash.done')`)); t++) { if (t > 200) throw new Error(`The game did not load from ${URL_} (it must be the dev server)`); await sleep(100) }
    await sleep(600)
  }
  const shot = async (file, clip, options = {}) => { writeFileSync(join(ROOT, file), Buffer.from((await send('Page.captureScreenshot', { format: 'png', clip, ...options })).data, 'base64')); console.log(file) }
  await send('Page.enable')

  // The icon: just his face. iOS and Android cut their own corners.
  await open('?level=1-1', 512, 512, 2)
  await run(`(() => {
    game.tick = () => {}
    document.querySelectorAll('#hud, .top').forEach(e => e.style.display = 'none')
    const { stage, spool } = game, { camera } = stage
    for (const c of stage.scene.children) if (!c.isLight && c !== spool.root && !c.isCamera && c.type !== 'Object3D') c.visible = false
    stage.sky.low.set('#ffd34d'); stage.sky.high.set('#f08a35')
    spool.barrel.visible = false; spool.blink = 9
    for (let i = 0; i < 90; i++) spool.update({ angle: 0, pull: 0, winding: 0, mood: 'open', look: { x: 9, y: 6 }, time: 1, dt: 1 / 60, calm: true })
    spool.body.rotation.z = 0; for (const c of spool.root.children) c.visible = c === spool.body
    camera.fov = 14; camera.position.set(0, 1.42, 12.1); camera.lookAt(0, 1.42, 0); camera.updateProjectionMatrix(); stage.shine(0, 1.4, 5); stage.render(1)
  })()`)
  await sleep(300)
  await shot('brand/icon.png', { x: 0, y: 0, width: 512, height: 512, scale: 1 })
  for (const [name, size] of [['favicon-32', 32], ['apple-touch-icon', 180], ['icon-192', 192], ['icon-512', 512]]) execFileSync('sips', ['-z', size, size, join(ROOT, 'brand/icon.png'), '--out', join(ROOT, `public/assets/ui/${name}.png`)])

  // The social card: the first of the computer's shots at The Terrace, just after it lands. Spool has come a lot closer, to be in it.
  await open('?level=1-6&solve', 1200, 630, 1)
  await run(`(() => {
    const { stage, spool, yarn } = game, { camera } = stage, tick = Object.getPrototypeOf(game).tick, render = stage.render, X = 10.7
    game.tick = () => {}; stage.render = () => {}
    document.querySelectorAll('#hud, .top').forEach(e => e.style.visibility = 'hidden')
    game.lay(game.level); game.out = 1; game.launch()
    for (let i = 0; i < 60 * 3.62; i++) tick.call(game, 1 / 60 + 1e-9)
    spool.root.position.x = X; for (const w of game.waiting) w.root.position.x += X; game.effects.root.visible = true
    for (let i = 0; i < 40; i++) spool.update({ angle: 24, pull: 0, winding: 0, mood: 'happy', look: { x: 12, y: 4 }, time: 0.2, dt: 1 / 60, calm: true })
    const { tip } = spool, at = game.flown.position; yarn.start(tip.x + X, tip.y); for (let i = 0; i < 50; i++) yarn.update({ x: tip.x + X, y: tip.y }, { x: at.x, y: at.y }, false, 9, 1 / 60)
    camera.fov = 26; camera.position.set(19.4, 6.6, 26.6); camera.lookAt(19.4, 4.35, 0); camera.updateProjectionMatrix(); stage.shine(19.4, 5, 30); render.call(stage, 1)
    const logo = document.querySelector('.logo').cloneNode(); logo.className = ''
    logo.style.cssText = 'position:absolute;z-index:8;left:26px;top:12px;width:530px;height:auto;filter:drop-shadow(0 8px 14px rgb(44 10 20 / 0.5))'
    const line = document.createElement('p'); line.textContent = 'Small buttons, big trouble.'
    line.style.cssText = 'position:absolute;z-index:8;left:330px;right:0;bottom:16px;margin:0;text-align:center;color:#fff;font-size:55px;line-height:1;font-weight:800;text-shadow:0 3px 0 rgb(44 10 20 / 0.8),0 0 18px rgb(44 10 20 / 0.8)'
    game.app.append(logo, line)
  })()`)
  await sleep(300)
  await shot('public/assets/img/og-image.jpg', { x: 0, y: 0, width: 1200, height: 630, scale: 1 }, { format: 'jpeg', quality: 88 })
  ws.close()
} finally {
  chrome.kill('SIGKILL')
  rmSync(profile, { recursive: true, force: true, maxRetries: 4 })
}
