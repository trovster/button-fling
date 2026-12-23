type Hold = 'up' | 'down' | 'left' | 'right'
const KEYS: Record<string, Hold> = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' }
interface Actions {
  /** A press, before it's a pull. Returns whether it has been used up. */
  press(): boolean
  /** How far the finger is from where it landed, in pixels. */
  pull(x: number, y: number): void
  release(x: number, y: number): void
  cancel(): void
  space(): void; restart(): void; pause(): void; mute(): void
  /** The first touch. */
  touched(): void
  /** Whether keys play the game, instead of choosing a button. */
  playing(): boolean
}

/** Pulling back with a finger or mouse, and the same with keys. */
export class Input {
  readonly held = new Set<Hold>()
  private from?: { id: number; x: number; y: number }
  private act: Actions
  private controller = new AbortController()

  constructor(zone: HTMLElement, act: Actions) {
    this.act = act
    const options = { signal: this.controller.signal }
    addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const hold = KEYS[e.code]
      if (act.playing() && (hold || e.code === 'Space' || e.code === 'KeyR')) { e.preventDefault(); if (hold) this.held.add(hold); else if (!e.repeat) { if (e.code === 'Space') act.space(); else act.restart() } }
      else if (e.repeat) return
      else if (e.code === 'KeyP' || e.code === 'Escape') act.pause()
      else if (e.code === 'KeyM') act.mute()
    }, options)
    addEventListener('keyup', e => { const hold = KEYS[e.code]; if (hold) this.held.delete(hold) }, options)
    addEventListener('blur', () => this.clear(), options)
    addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') act.touched() }, options)

    // Another finger, or the side of a hand, does nothing while one is pulling.
    zone.addEventListener('pointerdown', e => {
      if (e.button || this.from) return
      e.preventDefault()
      if (act.press()) return
      zone.setPointerCapture(e.pointerId); this.from = { id: e.pointerId, x: e.clientX, y: e.clientY }
    }, options)
    zone.addEventListener('pointermove', e => { const { from } = this; if (from?.id === e.pointerId) act.pull(e.clientX - from.x, e.clientY - from.y) }, options)
    zone.addEventListener('pointerup', e => { const { from } = this; if (from?.id === e.pointerId) { this.from = undefined; act.release(e.clientX - from.x, e.clientY - from.y) } }, options)
    zone.addEventListener('pointercancel', e => { if (this.from?.id === e.pointerId) this.clear() }, options)
  }
  clear() { this.held.clear(); if (this.from) { this.from = undefined; this.act.cancel() } }
  dispose() { this.controller.abort() }
}
