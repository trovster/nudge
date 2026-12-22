export interface Actions { jump(): void; paw(): void; meow(): void; pause(): void; mute(): void; /** A quick touch or click on the scene, not a drag. */ tap(x: number, y: number): void }

type Pointer = { stick: boolean; x: number; y: number; /** When it came down, and how far it has moved since. */ since: number; far: number }
const WALK: Record<string, [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
}
const KEYS = { Space: 'jump', KeyE: 'paw', KeyQ: 'meow', KeyP: 'pause', Escape: 'pause', KeyM: 'mute' } as const
/** The thumb travels this far for full tilt, and this little counts as still. */
const FULL = 56, DEAD = 8
/** A touch shorter than this, in ms, that moves less than this, in pixels, is a tap. */
const QUICK = 350, STILL = 10
/** The mouse steers once it has moved this far, in pixels, so that nudging it on your way to the keyboard doesn't. */
const MEANT = 60
/** Held keys walk at SLOW, then break into a trot over RAMP ms. Shift stays at SLOW. */
const SLOW = 0.55, RAMP = 600

/** A thumb stick on the left, looking around on the right, three buttons, and the keyboard and mouse. */
export class Input {
  private keys = new Set<string>()
  private shift = false
  private since = 0
  private pointers = new Map<number, Pointer>()
  private tilt = { x: 0, y: 0 }
  private base = { x: 0, y: 0 }
  private look = { x: 0, y: 0 }
  /** Where the mouse is, once you're using it to steer. */
  mouse: { x: number; y: number } | undefined
  private from: { x: number; y: number } | undefined
  private stick: HTMLElement
  private controller = new AbortController()

  constructor(root: HTMLElement, act: Actions) {
    const options = { signal: this.controller.signal }
    const canvas = root.querySelector('canvas')!
    this.stick = root.querySelector<HTMLElement>('#stick')!
    if (matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).get('touch') === '1') root.classList.add('touch')
    root.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') root.classList.add('touch') }, { ...options, capture: true })

    /** In a menu, Space belongs to whichever button has the focus. */
    const menu = () => root.dataset.state === 'title' || root.dataset.state === 'paused'
    addEventListener('keydown', e => {
      this.shift = e.shiftKey
      // macOS sends no keyup for keys let go while Command is down.
      if (e.metaKey || e.ctrlKey || e.altKey) return this.keys.clear()
      if (WALK[e.code]) {
        e.preventDefault()
        if (!this.keys.size) this.since = performance.now()
        this.keys.add(e.code)
        return
      }
      const action = KEYS[e.code as keyof typeof KEYS]
      if (!action || (e.code === 'Space' && menu())) return
      e.preventDefault()
      if (!e.repeat) act[action]()
    }, options)
    addEventListener('keyup', e => {
      this.shift = e.shiftKey
      this.keys.delete(e.code)
      if (e.code === 'Space' && !menu()) e.preventDefault() // Firefox clicks on keyup.
    }, options)

    canvas.addEventListener('pointerdown', e => {
      if (e.button) return
      e.preventDefault()
      const box = canvas.getBoundingClientRect()
      const stick = e.pointerType !== 'mouse' && e.clientX - box.left < box.width / 2 && ![...this.pointers.values()].some(p => p.stick)
      this.pointers.set(e.pointerId, { stick, x: e.clientX, y: e.clientY, since: e.timeStamp, far: 0 })
      try { canvas.setPointerCapture(e.pointerId) } catch { /* the pointer has already gone */ }
      if (!stick) return
      this.base = { x: e.clientX, y: e.clientY }
      this.draw(0, 0)
      this.stick.dataset.show = ''
    }, options)
    canvas.addEventListener('pointermove', e => {
      const p = this.pointers.get(e.pointerId)
      if (!p) return
      p.far += Math.hypot(e.clientX - p.x, e.clientY - p.y)
      if (!p.stick) { this.look.x += e.clientX - p.x; this.look.y += e.clientY - p.y }
      p.x = e.clientX; p.y = e.clientY
      if (!p.stick) return
      let dx = p.x - this.base.x, dy = p.y - this.base.y, far = Math.hypot(dx, dy)
      if (far > FULL) { // the base follows the thumb
        const k = FULL / far
        this.base.x += dx * (1 - k); this.base.y += dy * (1 - k)
        dx *= k; dy *= k; far = FULL
      }
      const m = Math.max(0, far - DEAD) / (FULL - DEAD)
      this.tilt = m ? { x: dx / far * m, y: -dy / far * m } : { x: 0, y: 0 }
      this.draw(dx, dy)
    }, options)

    addEventListener('pointermove', e => {
      // Dragging turns the view, so meanwhile forward is straight ahead.
      if (e.pointerType !== 'mouse' || e.buttons) { this.mouse = this.from = undefined; return }
      const { clientX: x, clientY: y } = e
      this.from ??= { x, y }
      if (this.mouse || Math.hypot(x - this.from.x, y - this.from.y) > MEANT) this.mouse = { x, y }
    }, options)

    const end = (e: PointerEvent) => {
      const p = this.pointers.get(e.pointerId)
      if (p?.stick) this.drop()
      this.pointers.delete(e.pointerId)
      if (p && e.type === 'pointerup' && p.far < STILL && e.timeStamp - p.since < QUICK) act.tap(e.clientX, e.clientY)
    }
    for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, end, { ...options, capture: true })
    root.addEventListener('lostpointercapture', end, options)

    for (const name of ['jump', 'paw', 'meow'] as const) {
      const button = root.querySelector<HTMLElement>(`#${name}`)!
      let last = -Infinity
      button.addEventListener('pointerdown', e => {
        if (e.button) return
        e.preventDefault()
        last = e.timeStamp
        act[name]()
      }, options)
      // Keyboards and screen readers only send a click, with no press count.
      button.addEventListener('click', e => { if (!e.detail && e.timeStamp - last > 500) act[name]() }, options)
    }
    for (const name of ['pause', 'mute'] as const) root.querySelector(`#${name}`)!.addEventListener('click', () => act[name](), options)

    addEventListener('blur', () => this.clear(), options)
    document.addEventListener('visibilitychange', () => document.hidden && this.clear(), options)
    root.addEventListener('contextmenu', e => e.preventDefault(), options)
    // iOS Safari pinch-zooms whatever the viewport tag says; a trackpad pinch arrives as ctrl+wheel.
    for (const type of ['gesturestart', 'gesturechange']) addEventListener(type, e => e.preventDefault(), { ...options, passive: false })
    root.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault() }, { ...options, passive: false })
  }

  private draw(dx: number, dy: number) {
    const box = this.stick.parentElement!.getBoundingClientRect()
    this.stick.style.left = `${this.base.x - box.left}px`
    this.stick.style.top = `${this.base.y - box.top}px`
    ;(this.stick.firstElementChild as HTMLElement).style.translate = `${dx}px ${dy}px`
  }
  private drop() {
    this.tilt = { x: 0, y: 0 }
    delete this.stick.dataset.show
  }

  /** Where to walk: x right, y forward, length 0-1. */
  get move(): { x: number; y: number } {
    if ([...this.pointers.values()].some(p => p.stick)) return { ...this.tilt }
    let x = 0, y = 0
    for (const code of this.keys) { x += WALK[code][0]; y += WALK[code][1] }
    const length = Math.hypot(x, y)
    if (!length) return { x: 0, y: 0 }
    const speed = this.shift ? SLOW : SLOW + (1 - SLOW) * Math.min(1, (performance.now() - this.since) / RAMP)
    return { x: x / length * speed, y: y / length * speed }
  }
  /** Pixels dragged since the last call, for looking around. */
  takeLook() {
    const look = this.look
    this.look = { x: 0, y: 0 }
    return look
  }
  clear() {
    this.keys.clear(); this.pointers.clear()
    this.shift = false
    this.look = { x: 0, y: 0 }
    this.mouse = this.from = undefined
    this.drop()
  }
  dispose() { this.controller.abort(); this.clear() }
}
