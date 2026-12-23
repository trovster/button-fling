import { LoadingManager, Vector3 } from 'three'
import { Haptics } from '../Haptics.ts'
import { Input } from '../Input.ts'
import { Sound } from '../Sound.ts'
import { readMuted, readStars, saveMuted, saveStars } from '../Storage.ts'
import { LEVELS } from '../levels.ts'
import { clamp, lerp, smooth } from '../sim/Noise.ts'
import { BUTTONS, PIECES, cosine, long, sine } from '../sim/Pieces.ts'
import type { Level } from '../sim/Pieces.ts'
import { Round, SPARE } from '../sim/Round.ts'
import type { Play } from '../sim/Round.ts'
import { PLACES, STEP, YARD, ready as physics, tidy } from '../sim/Yard.ts'
import type { Event } from '../sim/Yard.ts'
import solutions from '../solutions.json'
import { Effects } from './Effects.ts'
import { loadFabrics } from './Fabric.ts'
import { LOOKS } from './Look.ts'
import { Scenery } from './Scenery.ts'
import { BARREL, Spool } from './Spool.ts'
import type { Mood } from './Spool.ts'
import { Stage } from './Stage.ts'
import { COLORS, Stitches, Things, YARN, Yarn, button, moth } from './Things.ts'

type State = 'title' | 'levels' | 'playing' | 'results' | 'paused'
const PLAYS = solutions as unknown as Record<string, Play[]>
/** Vibration: milliseconds on, off, on… */
const FEEL = { fling: [55], tug: [35, 25, 35, 25, 35], crash: [90, 40, 60], crumple: [40], win: [60, 60, 60, 60, 160] }
/** Seconds to look at the building before the view moves back to Spool, and for a cloth to cover the picture. */
const PEEK = 1.15, WIPE = 0.42
/** Half the angle that the shorter side of the screen takes up, and how far the camera looks down. */
const HALF = 13 * Math.PI / 180, DOWN = 0.1

export class Game {
  static async create(app: HTMLElement, progress: (part: number) => void, ready: () => void) {
    const manager = new LoadingManager()
    const loaded = new Promise<void>((done, fail) => {
      manager.onProgress = (_, now, all) => progress(now / all * 0.8)
      manager.onLoad = done; manager.onError = url => fail(new Error(`Couldn't load ${url}`))
    })
    loadFabrics(manager)
    await Promise.all([loaded, physics(), document.fonts.load('700 54px "Grandstander Variable"')]) // the font is for the rulers and tins
    const game = new Game(app)
    await game.stage.renderer.compileAsync(game.stage.scene, game.stage.camera)
    progress(1)
    game.start(ready)
    return game
  }

  readonly stage: Stage
  readonly input: Input
  round!: Round
  level!: Level
  private app: HTMLElement
  private scenery?: Scenery
  private things!: Things
  private spool = new Spool()
  private yarn = new Yarn()
  private aimed = new Stitches('#fff8e6', 26, 0.105, 0.5)
  private trail = new Stitches(YARN, 60, 0.07, 0.3)
  private effects = new Effects()
  private guest = moth()
  private sound?: Sound
  private haptics = new Haptics(document.getElementById('field')!)
  private state: State = 'title'
  private stars = readStars()
  private picks: HTMLButtonElement[] = []
  private muted = readMuted()
  private calm = matchMedia('(prefers-reduced-motion: reduce)')
  private options = new URLSearchParams(location.search)

  /** The aim, which stays for the next button. `pull` is how far back the cannon is, from 0 to 1. */
  private aim = { angle: 24, speed: 25, pull: 0, keys: false }
  /** The path of the last button, up to the first thing it touched. */
  private path: { x: number; y: number }[] = []
  /** The buttons that are waiting, the one that's in the air, and the one that's being wound back in. */
  private waiting = Array.from({ length: 6 }, () => ({ root: button('small'), kind: '' }))
  private flown = button('small')
  private returning?: { x: number; y: number; at: number }
  private bounds = { left: 0, right: 0, middle: 0, top: 0 }
  /** How close the camera is to the building, from 0 to 1, and where it looks when it is. */
  private near = 0
  private watch = { x: 0, y: 0 }
  /** Time that hasn't been stepped yet, time since play began, and all the time there has been. */
  private owed = 0
  private played = 0
  private time = 0
  private since = 0
  private last = 0
  private ended = 0
  private jolt = 0
  private knocks = { at: 0, count: 0 }
  private face: { mood: Mood; until: number } = { mood: 'open', until: 0 }
  private out = 0
  private leaving?: { at: number; then: () => void }
  private toastEnds = 0
  private controller = new AbortController()
  private observer: ResizeObserver
  private frame = 0
  private stats?: HTMLElement
  private pace = { time: 0, frames: 0 }
  private ui: Record<(typeof IDS)[number], HTMLElement>

  private constructor(app: HTMLElement) {
    this.app = app
    this.ui = Object.fromEntries(IDS.map(id => [id, document.getElementById(id)!])) as typeof this.ui
    const canvas = app.querySelector('canvas')!
    this.stage = new Stage(canvas); this.stage.sky.up = 1
    this.stage.scene.add(this.spool.root, this.yarn.mesh, this.yarn.arrows, this.aimed.mesh, this.trail.mesh, this.effects.root, this.flown, this.guest, ...this.waiting.map(w => w.root))

    this.input = new Input(this.ui.field, {
      press: () => this.press(),
      pull: (x, y) => this.draw(x, y),
      release: (x, y) => { this.draw(x, y); if (this.aim.pull > 0) this.fling() },
      cancel: () => { this.aim.pull = 0 },
      space: () => { if (!this.press()) { this.aim.keys = true; this.fling() } },
      restart: () => this.go(this.level),
      pause: () => (this.state === 'paused' ? this.resume() : this.state === 'levels' ? this.close() : this.pause()),
      mute: () => this.mute(),
      touched: () => app.classList.add('touch'),
      playing: () => this.state === 'playing',
    })
    if (matchMedia('(pointer: coarse)').matches || this.options.has('touch')) app.classList.add('touch')

    const { signal } = this.controller, on = (id: string, act: () => void) => document.getElementById(id)!.addEventListener('click', act, { signal })
    on('go', () => this.go(this.next())); on('choose', () => this.choose()); on('close', () => this.close()); on('again', () => this.go(this.level)); on('restart', () => this.go(this.level)); on('retry', () => this.go(this.level)); on('onward', () => this.go(this.after()))
    on('resume', () => this.resume()); on('pause', () => this.pause()); on('mute', () => this.mute()); on('others', () => this.choose()); on('leave', () => this.choose())
    addEventListener('keydown', e => this.steer(e), { signal })
    for (const type of ['keydown', 'click', 'pointerup'] as const) addEventListener(type, () => this.wake(), { signal })
    addEventListener('blur', () => this.pause(), { signal })
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); else this.sound?.setActive(this.state !== 'paused') }, { signal })

    this.observer = new ResizeObserver(() => this.fit()); this.observer.observe(canvas)
    if (this.options.has('stats')) { this.stats = document.createElement('div'); this.stats.className = 'stats'; app.append(this.stats) }
    this.showMute(); for (const b of [this.ui.go, this.ui.onward, this.ui.again]) this.haptics.button(b)
    this.fit(); this.deal()
    const asked = LEVELS.find(l => l.id === this.options.get('level'))
    this.lay(asked ?? this.next())
    if (asked) this.launch()
    else if (!app.classList.contains('touch')) this.ui.go.focus({ preventScroll: true })
  }
  private start(ready: () => void) {
    this.last = performance.now()
    let first = true
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop)
      const ms = now - this.last; this.last = now
      this.tick(Math.min(0.1, Math.max(0, ms / 1000)))
      if (first) { first = false; ready() } else this.stage.pace(ms)
      if (this.stats) this.count(ms)
    }
    this.frame = requestAnimationFrame(loop)
  }
  private count(ms: number) {
    const p = this.pace, { info } = this.stage.renderer
    p.time += ms; p.frames++
    if (p.time > 500) { this.stats!.textContent = `${Math.round(p.frames / p.time * 1000)} fps  ${info.render.calls} calls  ${Math.round(info.render.triangles / 1000)}k triangles  ${this.aim.angle}° ${this.aim.speed} m/s`; p.time = p.frames = 0 }
  }
  private fit() {
    const { clientWidth: w, clientHeight: h } = this.stage.renderer.domElement
    if (!w || !h) return
    this.stage.resize(w, h); this.input.clear()
  }

  // Levels

  /** Whether a level can be played: it has been cleared, or the one before it has. */
  private open(i: number) { return i === 0 || this.options.has('unlock') || !!this.stars[LEVELS[i]!.id] || !!this.stars[LEVELS[i - 1]!.id] }
  /** The first level that hasn't been cleared. Once they all have, it's the first again. */
  private next() { return LEVELS.find((l, i) => !this.stars[l.id] && this.open(i)) ?? LEVELS[0]! }
  private after() { return LEVELS[LEVELS.indexOf(this.level) + 1] ?? LEVELS[0]! }
  /** Lays out a card of six buttons for each place. */
  private deal() {
    const next = this.next(), got = Object.values(this.stars).reduce((a: number, b) => a + b!, 0)
    this.picks = LEVELS.map((l, i) => {
      const b = document.createElement('button'), stars = this.stars[l.id] ?? 0, state = stars ? 'sewn' : this.open(i) ? 'open' : 'chalk'
      b.type = 'button'; b.className = 'pick'; b.dataset.pick = state; b.disabled = state === 'chalk'; b.toggleAttribute('data-next', l === next)
      b.style.setProperty('--piece', COLORS[i % COLORS.length]!)
      b.innerHTML = `<b>${l.id.slice(2)}</b><span class="stars" aria-hidden="true">${star(stars)}</span>`
      b.setAttribute('aria-label', `${l.id} ${l.name}${stars ? `, ${stars} of 3 stars` : state === 'open' ? '' : ', not open yet'}`)
      b.addEventListener('click', () => this.go(l), { signal: this.controller.signal })
      return b
    })
    this.ui.places.replaceChildren(...LOOKS.map((look, p) => {
      const row = document.createElement('section'), name = document.createElement('h3'), six = document.createElement('div')
      row.className = 'place'; row.dataset.place = String(p + 1); name.textContent = look.name; six.append(...this.picks.slice(p * 6, p * 6 + 6)); row.append(name, six)
      return row
    }))
    this.ui.total.textContent = `${got} of ${LEVELS.length * 3}`
    this.ui.which.textContent = Object.keys(this.stars).length === LEVELS.length ? 'Every moth is gone!' : `${next.id} ${next.name}`
    this.ui.go.firstElementChild!.textContent = Object.keys(this.stars).length ? 'Carry on' : 'Fling!'
  }
  /** Arrow keys move between the buttons on the cards. */
  private steer(e: KeyboardEvent) {
    if (this.state !== 'levels' || !e.code.startsWith('Arrow')) return
    const step = e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : e.code === 'ArrowDown' ? 6 : -6, now = Math.max(0, this.picks.indexOf(document.activeElement as HTMLButtonElement)), to = this.picks[now + step]
    e.preventDefault(); if (to && !to.disabled) to.focus({ preventScroll: true })
  }

  // Screens

  private set(state: State) { this.state = state; this.since = 0; this.app.dataset.state = state }
  /** Sound can only start inside a press. */
  private wake() {
    try { this.sound ??= new Sound(this.muted) } catch { return }
    if (this.state !== 'paused') this.sound.setActive(true)
  }
  private mute() { this.muted = !this.muted; saveMuted(this.muted); this.wake(); this.sound?.setMuted(this.muted); this.showMute() }
  private showMute() { this.ui.mute.setAttribute('aria-pressed', String(this.muted)) }

  /** Builds a level, ready to play. */
  private lay(level: Level) {
    const look = LOOKS[level.place]!, { scene, key, fill, sky } = this.stage
    if (this.level?.place !== level.place) {
      if (this.scenery) { this.scenery.dispose(); scene.remove(this.scenery.root) }
      this.scenery = new Scenery(look, level.place + 3); scene.add(this.scenery.root)
      sky.low.set(look.sky.low); sky.high.set(look.sky.high); key.color.set(look.light.key); key.intensity = look.light.power; fill.color.set(look.light.above); fill.groundColor.set(look.light.below); fill.intensity = look.light.fill
    }
    if (this.things) { this.things.dispose(); scene.remove(this.things.root); this.round.free() }
    this.level = level; this.round = new Round(level, PLAYS[level.id]!.length, e => this.hear(e)); this.things = new Things(this.round, look); scene.add(this.things.root)
    const reach = level.parts.map(([kind, x, y, angle = 0]) => { const { w, h } = PIECES[kind], c = Math.abs(cosine(angle)), s = Math.abs(sine(angle)); return { x, half: w * c + h * s, y: y + w * s + h * c } })
    const left = Math.min(...reach.map(r => r.x - r.half), ...level.moths.map(m => m[0] - 1)), right = Math.max(...reach.map(r => r.x + r.half), ...level.moths.map(m => m[0] + 1))
    this.bounds = { left, right, middle: (left + right) / 2, top: Math.max(...reach.map(r => r.y), ...level.moths.map(m => m[1] + 1.2)) }
    this.owed = this.played = this.jolt = this.ended = 0; this.path = []; this.returning = undefined; this.aim = { angle: 24, speed: 25, pull: 0, keys: false }; this.face = { mood: 'open', until: 0 }
    this.near = 1; this.aside = 0; this.watch = { x: this.bounds.middle, y: 0 }; this.yarn.stop(); this.flown.visible = false; this.trail.mesh.count = 0; this.effects.clear(); this.sound?.whirr(0)
    this.ui.name.textContent = `${level.id} ${level.name}`; this.showButtons()
  }
  /** From the title it simply starts, if that level is the one in the picture. Any other time, a cloth covers the change. */
  private go(level: Level) {
    if (this.leaving || (this.state === 'results' && this.since < 0.4)) return
    this.wake()
    if (this.state === 'title' && level === this.level) { this.launch(); return }
    this.cover(() => { this.lay(level); this.out = 1; this.launch() })
  }
  private cover(then: () => void) { if (this.leaving) return; this.leaving = { at: this.time + WIPE, then }; this.ui.wipe.dataset.on = 'in' }
  private launch() {
    this.toast(''); this.set('playing'); this.input.clear(); this.sound?.setActive(true)
    ;(document.activeElement as HTMLElement | null)?.blur()
  }
  /** The cards of levels, over whatever was there. */
  private choose() {
    if (this.leaving) return
    this.sound?.setActive(true); this.haptics.stop(); this.deal(); this.back = this.state === 'title' ? 'title' : 'elsewhere'; this.set('levels')
    this.ui.places.scrollTop = 0
    const next = this.picks[LEVELS.indexOf(this.next())]!; next.scrollIntoView({ block: 'nearest' }); if (!this.app.classList.contains('touch')) next.focus({ preventScroll: true })
  }
  private back: 'title' | 'elsewhere' = 'title'
  private close() {
    if (this.leaving) return
    const home = () => { this.set('title'); if (!this.app.classList.contains('touch')) this.ui.go.focus({ preventScroll: true }) }
    if (this.back === 'title') home(); else this.cover(() => { this.lay(this.next()); this.out = 0; home() })
  }
  private pause() {
    this.input.clear()
    if (this.state !== 'playing' || this.leaving) return
    this.set('paused'); this.haptics.stop(); this.sound?.whirr(0); this.sound?.setActive(false)
    this.ui.resume.focus({ preventScroll: true })
  }
  private resume() { if (this.state !== 'paused' || this.leaving) return; this.set('playing'); this.input.clear(); this.sound?.setActive(true); (document.activeElement as HTMLElement | null)?.blur() }

  private results() {
    const { ui, round, level } = this, won = round.state === 'won', { stars, used, par } = round, before = this.stars[level.id] ?? 0, last = level === LEVELS.at(-1), left = round.yard.left
    if (won && stars > before) { this.stars[level.id] = stars; saveStars(this.stars) }
    ui.end.textContent = !won ? 'So close!' : last ? 'Every moth is gone!' : ['', 'Shoo!', 'Good shot!', 'Perfect!'][stars]!
    ui.medal.innerHTML = star(stars); ui.medal.hidden = !won; ui.medal.setAttribute('aria-label', `${stars} of 3 stars`)
    ui.told.textContent = !won ? `${left === 1 ? 'One moth is' : `${left} moths are`} still at home.` : used < par ? `${count(used, 'button')}! Even Spool needed ${par}.` : stars < 3 ? `${count(used, 'button')}. Spool can do it in ${par}.` : used === 1 ? 'It only took one button.' : `${count(used, 'button')}, the same as Spool.`
    // Losing puts another go first.
    ui.onward.hidden = !won; ui.onward.firstElementChild!.textContent = last ? 'Back to the start' : 'Next'; ui.again.className = won ? 'small' : 'big'
    this.set('results')
    if (won) for (let i = 0; i < stars; i++) setTimeout(() => { if (this.state === 'results') this.sound?.star(i) }, 250 + i * 220); else this.sound?.lose()
    if (!this.app.classList.contains('touch')) (won ? ui.onward : ui.again).focus({ preventScroll: true })
  }
  private toast(text: string, length = 1.3) { const { toast } = this.ui; toast.textContent = text; toast.toggleAttribute('data-show', !!text); this.toastEnds = this.time + length }
  private showButtons() {
    const { round, ui } = this, all = round.par + SPARE
    ui.left.innerHTML = Array.from({ length: all }, (_, i) => `<i style="--c:${this.level.coats?.includes(i) ? '#7b3f22' : COLORS[i % COLORS.length]}"${i >= round.used ? ' data-got' : ''}></i>`).join('')
    ui.left.setAttribute('aria-label', `${count(round.buttons.length, 'button')} left`)
  }

  // Playing

  /** A press while a button's out is a tug. */
  private press() {
    if (this.state !== 'playing' || this.leaving) return true
    if (this.round.yard.shot) { if (!this.auto && this.round.tug()) this.haptics.play(FEEL.tug); return true }
    this.played = Math.max(this.played, PEEK) // that's enough of the building
    return !this.round.ready || this.auto
  }
  /** Pulling back: the opposite way to where it goes, and further is faster. */
  private draw(x: number, y: number) {
    if (this.state !== 'playing' || !this.round.ready || this.auto) return
    const { aim, stage } = this, reach = clamp(Math.min(stage.width, stage.height) * 0.3, 90, 190), far = long(x, y), dead = 22, was = Math.round(aim.pull * 9)
    if (far < dead) { aim.pull = 0; return }
    let angle = Math.atan2(y, -x) * 180 / Math.PI; if (angle < -90) angle += 360 // a pull upwards aims at the ground, so it's flat
    Object.assign(aim, tidy(angle, lerp(YARD.slow, YARD.fast, clamp((far - dead) / (reach - dead), 0, 1))), { pull: clamp((far - dead) / (reach - dead), 0.05, 1), keys: false })
    const now = Math.round(aim.pull * 9); if (now !== was) this.sound?.notch(aim.pull)
  }
  private fling() {
    const { aim, round } = this
    if (this.state !== 'playing' || !round.fling(aim.angle, aim.speed)) { aim.pull = 0; return }
    aim.pull = 0; this.owed = 0
  }
  /** The keys, while they're held. */
  private nudge(dt: number) {
    const { held } = this.input, { aim } = this
    if (!held.size || !this.round.ready || this.auto) return
    const up = (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0), more = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0)
    this.fine.angle = clamp((aim.keys ? this.fine.angle : aim.angle) + up * dt * 24, 0, YARD.high); this.fine.speed = clamp((aim.keys ? this.fine.speed : aim.speed) + more * dt * 4.5, YARD.slow, YARD.fast)
    Object.assign(aim, tidy(this.fine.angle, this.fine.speed), { keys: true }); this.played = Math.max(this.played, PEEK)
  }
  private fine = { angle: 0, speed: 0 }
  /** `?solve` plays the shots that the computer found. */
  private get auto() { return this.options.has('solve') }

  private hear(event: Event) {
    const { effects, sound, haptics, things, round } = this, feel = (mood: Mood, length: number) => { this.face = { mood, until: this.time + length } }
    switch (event.type) {
      case 'fling': {
        sound?.pop(); haptics.play(FEEL.fling); this.spool.fling(); const { x, y } = this.spool.tip; this.path = [{ ...YARD.mouth }]; this.yarn.start(x, y); this.returning = undefined
        effects.dust(x, y, '#ffffff', 9, -2); this.wear(this.flown, event.kind, round.used); this.flown.visible = true; this.showButtonsSoon = true; feel('wide', 0.5); break
      }
      case 'touch': if (event.y > 1.2 && event.hard > 5 && !this.calm.matches) this.jolt = clamp(event.hard / 22, 0.35, 1); break
      case 'tug': sound?.zip(); feel('open', 0.6); break
      case 'home': sound?.home(); this.returning = { x: event.x, y: event.y, at: this.time }; this.landed = this.time; break
      case 'moth': {
        const left = round.yard.left, nth = this.level.moths.length - left
        things.shoo(event.moth, event.x, event.y, this.time); sound?.moth(nth); effects.dust(event.x, event.y, '#d9c3a6', 8); effects.sparkle(event.x, event.y + 0.4, '#ffc531', 8); feel('happy', 1); if (left) this.toast('Shoo!', 0.8); break
      }
      case 'crumple': sound?.crumple(); haptics.play(FEEL.crumple); effects.burst(event.x, event.y, Things.scraps.box, 1.6); break
      case 'bump': {
        // A falling house makes a lot of noise at once, so only so much of it is heard.
        const hard = clamp((event.hard - 1.6) / 14, 0, 1)
        if (this.knocks.at !== this.time) { this.knocks.at = this.time; this.knocks.count = Math.max(0, this.knocks.count - 0.5) }
        if (this.knocks.count < 4) { this.knocks.count++; sound?.knock(event.kind, hard) }
        if (hard > 0.3) { effects.burst(event.x, event.y, Things.scraps[event.kind], 0.25); if (event.kind === 'tin') { haptics.play(FEEL.crash); if (!this.calm.matches) this.jolt = Math.max(this.jolt, 0.55) } }
      }
    }
  }
  private showButtonsSoon = false
  /** Makes one of the buttons look like a certain one. */
  private wear(root: typeof this.flown, kind: 'small' | 'coat', nth: number) { root.clear(); root.add(button(kind, nth)) }

  /** Whether a press would tug the button back. */
  private get loose() { const { shot } = this.round.yard; return this.state === 'playing' && !this.auto && this.round.state === 'play' && !!shot && shot.touched >= 0 && shot.tugged < 0 }
  /** Nobody has won the first level yet. */
  private get novice() { return this.level.id === '1-1' && !this.stars['1-1'] }
  /** The first button ever stops just after it lands, until it has been tugged, so that nobody misses it. */
  private get waits() { const { used, yard: { shot } } = this.round; return this.loose && this.novice && used === 1 && shot!.age - shot!.touched >= 0.4 / STEP }

  private play(dt: number) {
    const { round } = this; this.played += dt; this.owed += dt
    while (this.owed >= STEP) {
      if (this.waits) { this.owed = 0; break }
      this.owed -= STEP
      if (this.auto && this.state === 'playing') this.perform()
      round.step(); this.things.sync()
      const { shot } = round.yard; if (shot && shot.touched < 0) this.path.push(this.things.button(1))
    }
    if (this.showButtonsSoon) { this.showButtonsSoon = false; this.showButtons() }
  }
  /** Just as `Round.replay` does it, so that it always ends the same way. */
  private perform() {
    const { round, aim } = this, { shot } = round.yard, plays = PLAYS[this.level.id]!, play = plays[round.used - (shot ? 1 : 0)]
    if (!play) return
    if (shot) { if (shot.touched >= 0 && shot.age - shot.touched >= play[2]) round.tug(); return }
    aim.angle = play[0]; aim.speed = play[1]; aim.pull = clamp((this.played - PEEK) * 0.9, 0, 1)
    if (this.played > PEEK + 1.2 && round.yard.calm) this.fling()
  }

  private tick(dt: number) {
    const calm = this.calm.matches
    if (this.leaving && this.time >= this.leaving.at) { const { then } = this.leaving; this.leaving = undefined; then(); this.ui.wipe.dataset.on = 'out' }
    const still = this.state === 'paused' && !this.leaving
    if (!still) { this.time += dt; this.since += dt }
    if (this.toastEnds && this.time > this.toastEnds) { this.toastEnds = 0; this.ui.toast.removeAttribute('data-show') }
    if (this.state === 'playing') this.nudge(dt)
    if (this.state === 'playing' || this.state === 'results') this.play(dt)
    if (this.state === 'playing' && this.round.state !== 'play') {
      if (!this.ended) { const won = this.round.state === 'won'; if (won) { this.sound?.win(); this.haptics.play(FEEL.win); this.toast('All gone!', 1.4) } this.face = { mood: won ? 'happy' : 'sad', until: Infinity } }
      this.ended += dt; if (this.ended > (this.round.state === 'won' ? 1.7 : 0.8)) this.results()
    }
    this.picture(still ? 0 : dt, calm)
    this.stage.render(calm ? 0.8 : 1)
  }

  private picture(dt: number, calm: boolean) {
    const { round, stage, things, spool, yarn, effects, time, bounds, aim } = this, { camera, width, height } = stage, { shot } = round.yard, k = (rate: number) => 1 - Math.exp(-dt * rate)
    // Drawn just behind the rules, so that everything moves smoothly.
    const t = clamp(this.owed / STEP, 0, 1), at = shot && things.button(t), upright = height > width, ratio = width / height, title = this.state === 'title' || (this.state === 'levels' && this.back === 'title'), over = round.state !== 'play'

    // The camera shows everything for aiming, and goes in close when there's something to see.
    this.out += ((title ? 0 : 1) - this.out) * (calm ? 1 : k(3.4))
    const closer = title ? 0 : over || this.played < PEEK || (shot ? at!.x > bounds.left - 13 : !round.yard.calm && !aim.pull && !this.input.held.size && time < this.landed + 2.4) ? 1 : 0
    this.near += (closer - this.near) * k(closer ? 4.2 : shot || over ? 4 : 3)
    const left = upright ? -2.3 : -5, right = bounds.right + 1.6, aimW = Math.max(right - left, 15.5 * ratio, (bounds.top + 2) / 0.72 * ratio), wide = bounds.right - bounds.left, nearW = Math.max(wide + (upright ? 3.4 : 9), Math.min(aimW * 0.56, 26), (bounds.top + 1.5) / 0.74 * Math.min(ratio, 1.9))
    const ground = upright ? 0.37 : 0.2, tx = at ? clamp(lerp(at.x, bounds.middle, 0.6), bounds.left, bounds.right) : bounds.middle, ty = at ? Math.max(0, at.y - nearW / ratio * (0.9 - ground)) : 0
    this.watch.x += (tx - this.watch.x) * k(4); this.watch.y += (ty - this.watch.y) * k(5)
    // Afterwards it comes back to Spool, next to the results or under them.
    this.aside = this.state === 'results' ? this.aside + (1 - this.aside) * k(3.2) : 0
    const near = smooth(0, 1, this.near), side = smooth(0, 1, this.aside), across = lerp(lerp(aimW, nearW, near), upright ? 9 : 8.4 * ratio, side), tall = across / ratio, jolt = this.jolt * this.jolt * 0.4, shake = (n: number) => jolt * Math.sin(time * n)
    this.jolt = Math.max(0, this.jolt - dt * 2.8)
    let cx = lerp(lerp((left + right) / 2 - (aimW - (right - left)) * (upright ? 0 : 0.1), this.watch.x, near), upright ? -0.2 : across * 0.25, side) + shake(61), cy = lerp(tall * (0.5 - ground) + this.watch.y * near, tall * (upright ? 0.27 : 0.32), side) + shake(73), away = Math.min(across, tall) / 2 / Math.tan(HALF)
    if (at) { cy = Math.max(cy, at.y + 1.8 - tall / 2); if (shot!.touched < 0) cx = Math.min(cx, at.x - 1.8 + across / 2) } // never lose sight of the button
    // The title looks along the ground from beside Spool, with the building in the distance.
    const from = new Vector3(cx, cy + Math.sin(DOWN) * away, Math.cos(DOWN) * away), to = new Vector3(cx, cy, 0), fov = 2 * Math.atan(tall / 2 / away) * 180 / Math.PI
    const o = smooth(0, 1, this.out); if (o < 0.999) { from.lerpVectors(upright ? UPRIGHT.from : WIDE.from, from, o); to.lerpVectors(upright ? UPRIGHT.to : WIDE.to, to, o) }
    camera.fov = lerp(upright ? 46 : ratio > 1.75 ? 40 : 2 * Math.atan(0.637 / ratio) * 180 / Math.PI, fov, o); camera.near = 1; camera.far = away + 190; camera.updateProjectionMatrix(); camera.position.copy(from); camera.lookAt(to)
    if (o < 0.6) stage.shine(9, 5, 46); else stage.shine(cx, cy, Math.max(across, Math.min(tall, 34)) * 1.12)

    this.scenery!.update(time, calm); things.update(t, time, calm)

    // Spool, his cannon, and the buttons he has left.
    const idle = round.ready && this.state !== 'results', mood: Mood = time < this.face.until ? this.face.mood : 'open', winding = shot && shot.tugged >= 0 && (shot.age - shot.tugged) * STEP < 0.9 || this.returning ? -22 : shot && shot.touched < 0 ? 14 : 0
    const target = at ?? (over ? undefined : title ? { x: 3 + 3 * Math.sin(time * 0.6), y: 4 + Math.sin(time * 0.9) } : { x: bounds.left, y: 3 })
    spool.update({ angle: aim.angle, pull: aim.pull, winding, mood, look: target, time, dt, calm })
    this.stack(idle, dt)
    this.guest.visible = o < 0.6 && !calm
    if (this.guest.visible) { this.guest.position.set((upright ? 3.1 : 2.4) + (upright ? 1.3 : 0.9) * Math.sin(time * 0.6), 4.3 + 0.7 * Math.sin(time * 0.9) + 0.2 * Math.sin(time * 5), 1.4); this.guest.rotation.set(0, -0.5 + 0.4 * Math.sin(time * 0.6), 0.1 * Math.sin(time * 2)); this.guest.scale.setScalar(1.25); this.guest.children[1]!.rotation.y = -Math.sin(time * 26) * 0.8 - 0.2; this.guest.children[2]!.rotation.y = Math.sin(time * 26) * 0.8 + 0.2 }

    // The button that's out, and its yarn.
    const { tip } = spool, pull = PLACES[this.level.place]!.pull
    if (at) { this.flown.position.set(at.x, at.y, 0); this.flown.rotation.z = at.r; yarn.update(tip, at, shot!.tugged >= 0, pull, dt); this.sound?.whirr(shot!.touched < 0 && this.state === 'playing' ? clamp(long(shot!.vx, shot!.vy) / 30, 0, 1) : 0) }
    else if (this.returning) {
      const b = this.returning, age = clamp((time - b.at) / (calm ? 0.01 : 0.42), 0, 1), e = age * age, x = lerp(b.x, tip.x, e), y = lerp(b.y, tip.y, e) + Math.sin(age * Math.PI) * 1.4
      this.flown.position.set(x, y, 0.8); this.flown.rotation.z -= dt * 14; yarn.update(tip, { x, y }, true, pull, dt); this.sound?.whirr(0)
      if (age >= 1) { this.returning = undefined; this.flown.visible = false; yarn.stop(); effects.dust(tip.x, tip.y, '#ffffff', 4) }
    }

    // Where the next one will go, and where the last one went.
    const aiming = idle && (aim.pull > 0 || aim.keys) && this.state === 'playing', points: { x: number; y: number }[] = []
    if (aiming) {
      const v = aim.speed * BUTTONS[round.buttons[0]!].speed * PLACES[this.level.place]!.speed, vx = v * cosine(aim.angle), vy = v * sine(aim.angle), end = Math.max(12.5 / Math.max(vx, 1), 0) // half the way to the buildings
      for (let i = 0; i <= 30; i++) { const s = BARREL / v + i / 30 * Math.min(end, 1.6 * vy / pull + 0.5); points.push({ x: YARD.mouth.x + vx * s, y: YARD.mouth.y + vy * s - pull * s * s / 2 }) }
    }
    this.aimed.show(points, 0.78, 1.3, 0.45); this.trail.show(idle && !title && this.path.length > 1 ? this.path : [], 0.95, 1.1)
    effects.update(dt)
    this.hint()
  }
  /** How far the camera has come back to Spool for the results, and when the last button came home. */
  private aside = 0
  private landed = -9

  /** The buttons that are waiting: the next one is in the barrel, and the rest are piled up behind him. */
  private stack(idle: boolean, dt: number) {
    const { round, waiting, spool } = this, k = 1 - Math.exp(-dt * 11)
    waiting.forEach((w, i) => {
      const nth = round.used + i + (idle ? 0 : 1), kind = round.buttons[nth - round.used - (idle ? 0 : 1)], key = kind ? `${kind}${nth + (idle ? 1 : 0)}` : ''
      if (w.kind !== key) { w.kind = key; if (kind) this.wear(w.root, kind, nth + (idle ? 1 : 0)) }
      w.root.visible = !!kind
      if (!kind) return
      const loaded = idle && i === 0, slot = i - (idle ? 1 : 0), a = spool.barrel.rotation.z, reach = BARREL - 0.35
      const x = loaded ? spool.barrel.position.x + Math.cos(a) * reach : -3 + (slot % 2) * 0.12, y = loaded ? spool.barrel.position.y + Math.sin(a) * reach + spool.root.position.y : 0.16 + slot * 0.33
      const p = w.root.position, far = loaded && Math.abs(p.x - x) + Math.abs(p.y - y) < 0.6
      p.x += (x - p.x) * (far || !dt ? 1 : k); p.y += (y - p.y) * (far || !dt ? 1 : k); p.z = loaded ? 0 : 0.2; w.root.rotation.x += ((loaded ? 0 : -Math.PI / 2) - w.root.rotation.x) * (dt ? k : 1); w.root.rotation.z = loaded ? a * 0.4 : 0
    })
  }
  private hint() {
    const touch = this.app.classList.contains('touch'), { round, aim, state } = this, { shot } = round.yard, first = this.novice, learn = state === 'playing' && !this.auto && round.state === 'play'
    const text = !learn ? '' : this.level.id === '2-4' && !this.stars['2-4'] && !shot && round.used < 2 ? 'Fling over the tins, then tug it back' : !first ? ''
      : shot ? (this.loose ? (touch ? 'Tap to pull it back to Spool' : 'Click or press Space to pull it back to Spool') : '') : this.played < PEEK ? '' : aim.pull > 0 ? 'Let go to fling' : touch ? 'Pull back anywhere, then let go' : aim.keys ? 'Space to fling' : 'Drag back and let go, or use the arrow keys and Space'
    if (this.ui.hint.textContent !== text) this.ui.hint.textContent = text
    this.ui.hint.toggleAttribute('data-show', !!text); this.ui.tug.toggleAttribute('data-show', this.loose); this.yarn.point(this.loose ? this.calm.matches ? 0 : this.time : undefined)
  }

  dispose() {
    cancelAnimationFrame(this.frame); this.controller.abort(); this.input.dispose(); this.observer.disconnect(); this.stats?.remove()
    this.round.free(); this.stage.dispose(); this.haptics.stop(); this.sound?.setActive(false)
  }
}
/** Where the title is seen from: on its side, and held upright. */
const WIDE = { from: new Vector3(-3.4, 3.6, 14), to: new Vector3(6.4, 3.9, 0) }, UPRIGHT = { from: new Vector3(-1, 3.9, 21), to: new Vector3(2.3, 3.1, 0) }
const IDS = ['field', 'go', 'which', 'places', 'total', 'name', 'left', 'toast', 'hint', 'tug', 'end', 'medal', 'told', 'onward', 'again', 'mute', 'resume', 'wipe'] as const
const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`
/** Three stars, of which this many are sewn on. */
const star = (n: number) => [0, 1, 2].map(i => `<svg${i < n ? ' data-got' : ''} aria-hidden="true"><use href="#i-star"/></svg>`).join('')
