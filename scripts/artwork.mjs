// Remakes the icons, logo.webp and social card: npm run artwork. See docs/artwork.md.
// It starts its own dev server, and needs Playwright's headless Chromium, or Chrome (or set CHROME_BIN).
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createServer } from 'vite'

const ROOT = resolve(import.meta.dirname, '..')
const cache = join(homedir(), 'Library/Caches/ms-playwright')
const BIN = [process.env.CHROME_BIN, ...(existsSync(cache) ? readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).map(d => join(cache, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell')) : []), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p))
if (!BIN) throw new Error('No Chrome found: set CHROME_BIN')
const work = mkdtempSync(join(tmpdir(), 'artwork-')), portFile = join(work, 'chrome/DevToolsActivePort')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const read = file => readFileSync(join(ROOT, file), 'utf8')
const dataUrl = (type, text) => `data:${type};base64,${Buffer.from(text).toString('base64')}`

// No reloading: the page must hold still even if someone is editing the game.
const server = await createServer({ root: ROOT, cacheDir: join(work, 'vite'), logLevel: 'error', server: { host: '127.0.0.1', port: 5390, hmr: false, watch: null } })
let chrome
try {
  await server.listen()
  const URL_ = server.resolvedUrls.local[0]
  chrome = spawn(BIN, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${join(work, 'chrome')}`, '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: 'ignore' })
  for (let t = 0; !existsSync(portFile) || !readFileSync(portFile, 'utf8').includes('\n'); t++) {
    if (t > 100) throw new Error('Chrome did not start')
    await sleep(100)
  }
  const target = (await (await fetch(`http://127.0.0.1:${readFileSync(portFile, 'utf8').split('\n')[0]}/json/list`)).json()).find(t => t.type === 'page')
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
  let id = 0
  const pending = new Map()
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data), call = pending.get(msg.id)
    if (!call) return
    pending.delete(msg.id); msg.error ? call.rej(new Error(msg.error.message)) : call.res(msg.result)
  }
  const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; pending.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })) })
  const run = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  const open = async (url, width, height) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    await send('Page.navigate', { url })
    await sleep(500)
  }
  const save = (file, base64) => {
    const bytes = Buffer.from(base64, 'base64')
    mkdirSync(join(ROOT, file, '..'), { recursive: true }); writeFileSync(join(ROOT, file), bytes)
    console.log(`${file}  ${Math.round(bytes.length / 1024)} KB`)
  }
  const shot = async (options = {}) => (await send('Page.captureScreenshot', { format: 'png', ...options })).data
  await send('Page.enable')

  // 1. Icons, square and full-bleed: iOS and Android cut their own corners.
  const icon = dataUrl('image/svg+xml', read('brand/icon.svg')), logo = dataUrl('image/svg+xml', read('brand/logo.svg'))
  for (const [name, size] of [['favicon-32', 32], ['apple-touch-icon', 180], ['icon-192', 192], ['icon-512', 512]]) {
    await open(dataUrl('text/html', `<body style="margin:0"><img src="${icon}" style="display:block;width:100vw">`), size, size)
    save(`public/assets/ui/${name}.png`, await shot())
  }

  // 2. The logo, transparent, as wide as the loading screen needs it on an iPhone (400 px at 3x).
  save('public/assets/ui/logo.webp', (await run(`(async () => {
    const image = new Image(); image.src = '${logo}'; await image.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 450 })
    canvas.getContext('2d').drawImage(image, 0, 0, 1200, 450)
    return canvas.toDataURL('image/webp', 0.92)
  })()`)).split(',')[1])

  // 3. The social card. Time only passes when the script says so, and chance is fixed, so it comes out the same every time.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.requestAnimationFrame = () => 0
    let seed = 7; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647` })
  await open(`${URL_}?at=counter_east`, 1200, 630)
  for (let t = 0; !(await run('!!window.game')); t++) {
    if (t > 600) throw new Error(`The game did not load: ${await run(`document.getElementById('splash').textContent`)}`)
    await sleep(100)
  }
  await run(`(async () => {
    const { world, chase } = game, { cat, things } = world
    document.querySelectorAll('#app > :not(canvas)').forEach((e) => e.style.display = 'none')
    game.cat.posing = false; game.show('playing')
    game.ratio = 2; game.resize() // Twice the pixels, for smooth edges and fine fur.
    chase.update = () => {
      const { camera } = chase
      camera.position.set(3.97, 1.29, -2.94); camera.fov = 41; camera.lookAt(3.66, 1.09, -1.5)
      camera.updateProjectionMatrix(); camera.updateMatrixWorld()
    }
    let now = game.last
    const frame = () => game.frame(now += 1000 / 60)
    /** Stands the thing of this kind nearest the end of the counter somewhere else, tipped towards the room. */
    const put = (kind, x, z, tip = 0) => {
      const { body } = things.filter((t) => t.name === kind).sort((a, b) => far(a) - far(b))[0]
      body.setTranslation({ x, y: 0.9205, z }, true); body.setRotation({ x: 0, y: 0, z: Math.sin(tip / 2), w: Math.cos(tip / 2) }, true)
      body.setLinvel({ x: 0, y: 0, z: 0 }, true); body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    }
    const far = ({ home: { at } }) => Math.hypot(at.x - 4.1, at.y - 0.92, at.z + 2.55)
    cat.place(4.12, 0.92, -1.95, -2.35)
    put('mug', 3.93, -2.2); put('glass', 4.3, -1.4); put('orange', 4.4, -1.6)
    for (let i = 0; i < 60; i++) frame()
    cat.paw()
    if (cat.target?.name !== 'mug') throw new Error('The cat is not reaching for the mug: ' + cat.target?.name)
    while (cat.mode === 'paw' && cat.t < 0.13) frame()
    // The moment after the tap, with the paw still out.
    put('mug', 3.905, -2.2, 0.3); game.things.step(); game.things.step(); game.accumulator = 0; game.draw(1 / 240)
    const card = document.createElement('div')
    card.style.cssText = 'position:absolute;inset:0;background:radial-gradient(440px 200px at 845px 165px, rgb(248 232 204 / 0.85), rgb(248 232 204 / 0.6) 50%, transparent)'
    card.innerHTML = '<img src="${logo}" style="position:absolute;left:556px;top:50px;width:590px">'
    game.root.append(card)
    await card.firstChild.decode()
  })()`)
  await sleep(300)
  save('public/assets/img/og-image.jpg', await shot({ format: 'jpeg', quality: 88 }))
  ws.close()
} finally {
  chrome?.kill('SIGKILL')
  await server.close()
  rmSync(work, { recursive: true, force: true, maxRetries: 4 })
}
