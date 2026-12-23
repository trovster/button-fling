import R from '@dimforge/rapier2d-deterministic-compat'
import { BUTTONS, PIECES, cosine, long, sine } from './Pieces.ts'
import type { Button, Kind, Level } from './Pieces.ts'

/** Loads the physics engine. Nothing here works before it has. */
export const ready = () => R.init()
export const STEP = 1 / 60
/** Metres and seconds. Run `npm run solve` after any change, because every level's par depends on these. */
export const YARD = {
  /** Twice the real thing, so that toys look small and quick. The Moon has a third of it. */
  pull: 20, moon: 7,
  /** Where buttons leave the cannon. */
  mouth: { x: 0, y: 3.1 },
  slow: 20, fast: 29, high: 75,
  /** The tug: how hard, how fast at most, for how long, towards how far above the mouth, and how near Spool it stops. */
  tug: { hard: 70, most: 16, long: 0.5, lift: 3, near: 7 },
  /** A moth goes when it's jolted this much, or moved this far. */
  jolt: 4, moved: 2,
  /** How hard a knock crumples a matchbox. */
  crush: 1500,
}
/** How hard things fall in each place, and how fast buttons go. */
export const PLACES = [{ pull: YARD.pull, speed: 1 }, { pull: YARD.pull, speed: 1 }, { pull: YARD.pull, speed: 1 }, { pull: YARD.moon, speed: 0.68 }]

export interface Piece { readonly kind: Kind; readonly body: R.RigidBody; /** The nail it hangs from. */ readonly nail?: { x: number; y: number }; gone: boolean; vx: number; vy: number }
export interface Moth { readonly body: R.RigidBody; readonly home: { x: number; y: number }; gone: boolean; vx: number; vy: number }
export interface Shot { readonly kind: Button; readonly body: R.RigidBody; /** Steps since it left. */ age: number; /** When it first touched something, and when it was tugged. */ touched: number; tugged: number; vx: number; vy: number }
export type Event = { type: 'fling'; kind: Button } | { type: 'touch'; x: number; y: number; hard: number } | { type: 'tug' } | { type: 'home'; x: number; y: number }
  | { type: 'moth'; moth: Moth; x: number; y: number } | { type: 'crumple'; piece: Piece; x: number; y: number } | { type: 'bump'; kind: Kind; x: number; y: number; hard: number }
export interface Saved { snap: Uint8Array; pieces: { h: number; gone: boolean }[]; moths: { h: number; gone: boolean; vx: number; vy: number }[]; shot?: { kind: Button; h: number; age: number; touched: number; tugged: number; vx: number; vy: number } }

/** The aim that is really used: half degrees and quarter metres, so that a shot can be written down and played again. */
export const tidy = (angle: number, speed: number) => ({ angle: Math.round(Math.min(YARD.high, Math.max(0, angle)) * 2) / 2, speed: Math.round(Math.min(YARD.fast, Math.max(YARD.slow, speed)) * 4) / 4 })

/** A building, whoever lives in it, and the button that's on its way. */
export class Yard {
  readonly level: Level
  readonly pieces: Piece[] = []
  readonly moths: Moth[] = []
  shot?: Shot
  /** Steps since anything moved much. */
  still = 60
  private world!: R.World
  private queue = new R.EventQueue(true)
  private tell?: (event: Event) => void
  private mark: number

  constructor(level: Level, tell?: (event: Event) => void, saved?: Saved) {
    this.level = level; this.mark = PLACES[level.place]!.pull * STEP
    if (saved) { this.load(saved); this.tell = tell; return }
    const w = this.world = new R.World({ x: 0, y: -PLACES[level.place]!.pull }); w.timestep = STEP
    w.createCollider(R.ColliderDesc.cuboid(80, 1).setTranslation(20, -1).setFriction(0.8))
    for (const [kind, x, y, angle = 0, hang] of level.parts) {
      const p = PIECES[kind], body = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, y).setRotation(angle * 0.017453292519943295))
      const shape = (p.round ? R.ColliderDesc.ball(p.w) : R.ColliderDesc.cuboid(p.w, p.h)).setDensity(p.weight).setFriction(p.grip).setRestitution(p.bounce)
      if (kind === 'box') shape.setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(YARD.crush)
      w.createCollider(shape, body)
      let nail
      if (hang) {
        nail = { x, y: y + hang }
        const post = w.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, y + hang))
        w.createImpulseJoint(R.JointData.revolute({ x: 0, y: 0 }, { x: hang * sine(angle), y: hang * cosine(angle) }), post, body, false); body.setAngularDamping(0.25)
      }
      this.pieces.push({ kind, body, nail, gone: false, vx: 0, vy: 0 })
    }
    for (const [x, y] of level.moths) {
      const body = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, y).setAngularDamping(3))
      w.createCollider(R.ColliderDesc.ball(0.6).setDensity(0.3).setFriction(0.8), body)
      this.moths.push({ body, home: { x, y }, gone: false, vx: 0, vy: 0 })
    }
    for (let i = 0; i < 60; i++) this.step() // lets everything settle before anyone sees it
    this.tell = tell
  }
  get left() { return this.moths.filter(m => !m.gone).length }
  /** Whether everything has stopped, more or less. */
  get calm() { return this.still > 20 }

  fling(angle: number, speed: number, kind: Button = 'small') {
    if (this.shot) return
    const aim = tidy(angle, speed), b = BUTTONS[kind], v = aim.speed * b.speed * PLACES[this.level.place]!.speed
    const body = this.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(YARD.mouth.x, YARD.mouth.y).setLinvel(v * cosine(aim.angle), v * sine(aim.angle)).setCcdEnabled(true))
    this.world.createCollider(R.ColliderDesc.ball(b.r).setDensity(b.weight).setFriction(0.6).setRestitution(0.25), body)
    const { x, y } = body.linvel()
    this.shot = { kind, body, age: 0, touched: -1, tugged: -1, vx: x, vy: y }; this.still = 0
    this.tell?.({ type: 'fling', kind })
  }
  /** Winds the yarn in with a jerk. Once for each button, and only once it has touched something. */
  tug() {
    const { shot } = this
    if (!shot || shot.touched < 0 || shot.tugged >= 0) return false
    shot.tugged = shot.age; shot.body.wakeUp(); this.tell?.({ type: 'tug' })
    return true
  }

  step() {
    const { shot, world, tell } = this
    if (shot && shot.tugged >= 0 && (shot.age - shot.tugged) * STEP < YARD.tug.long) {
      const { x, y } = shot.body.translation(), dx = YARD.mouth.x - x, dy = YARD.mouth.y + YARD.tug.lift - y, l = long(dx, dy), v = shot.body.linvel(), push = YARD.tug.hard * STEP * shot.body.mass()
      if (l > YARD.tug.near && (v.x * dx + v.y * dy) / l < YARD.tug.most) shot.body.applyImpulse({ x: dx / l * push, y: dy / l * push }, true)
    }
    world.step(this.queue)
    const hit = new Set<number>()
    this.queue.drainContactForceEvents(e => { hit.add(e.collider1()); hit.add(e.collider2()) })
    if (hit.size) for (const p of this.pieces) if (p.kind === 'box' && !p.gone && hit.has(p.body.collider(0).handle)) {
      const { x, y } = p.body.translation()
      p.gone = true; world.removeRigidBody(p.body); tell?.({ type: 'crumple', piece: p, x, y })
    }

    let fastest = 0
    for (const m of this.moths) {
      if (m.gone) continue
      const v = m.body.linvel(), { x, y } = m.body.translation(), jolt = long(v.x - m.vx, v.y - m.vy)
      m.vx = v.x; m.vy = v.y; fastest = Math.max(fastest, long(v.x, v.y))
      if (jolt > YARD.jolt || long(x - m.home.x, y - m.home.y) > YARD.moved) { m.gone = true; world.removeRigidBody(m.body); tell?.({ type: 'moth', moth: m, x, y }) }
    }
    for (const p of this.pieces) {
      if (p.gone) continue
      const v = p.body.linvel(), jolt = long(v.x - p.vx, v.y - p.vy + this.mark); p.vx = v.x; p.vy = v.y
      // What swings may go on swinging.
      if (!p.nail) fastest = Math.max(fastest, long(v.x, v.y))
      if (tell && jolt > 1.6 && !p.body.isSleeping()) { const { x, y } = p.body.translation(); tell({ type: 'bump', kind: p.kind, x, y, hard: jolt }) }
    }
    if (shot) {
      const v = shot.body.linvel(), { x, y } = shot.body.translation(), jolt = long(v.x - shot.vx, v.y - shot.vy + this.mark); shot.vx = v.x; shot.vy = v.y; shot.age++
      if (shot.touched < 0 && jolt > 1) { shot.touched = shot.age; tell?.({ type: 'touch', x, y, hard: jolt }) }
      const pace = long(v.x, v.y), since = (shot.age - shot.tugged) * STEP, idle = (shot.age - shot.touched) * STEP; fastest = Math.max(fastest, pace)
      if (x > 75 || y < -4 || shot.age > 60 * 20 || (shot.tugged >= 0 ? since > 0.9 && (pace < 2 || since > 1.8) : shot.touched >= 0 && idle > 5)) { world.removeRigidBody(shot.body); this.shot = undefined; tell?.({ type: 'home', x, y }) }
    }
    this.still = fastest < 0.25 ? this.still + 1 : 0
  }

  /** Everything there is to know, so that another yard can carry on from here. */
  save(): Saved {
    const { shot } = this
    return { snap: this.world.takeSnapshot(), pieces: this.pieces.map(p => ({ h: p.gone ? -1 : p.body.handle, gone: p.gone })), moths: this.moths.map(m => ({ h: m.gone ? -1 : m.body.handle, gone: m.gone, vx: m.vx, vy: m.vy })), shot: shot && { kind: shot.kind, h: shot.body.handle, age: shot.age, touched: shot.touched, tugged: shot.tugged, vx: shot.vx, vy: shot.vy } }
  }
  private load({ snap, pieces, moths, shot }: Saved) {
    this.world = R.World.restoreSnapshot(snap); this.world.timestep = STEP
    pieces.forEach(({ h, gone }, i) => { const [kind, x, y, , hang] = this.level.parts[i]!; this.pieces.push({ kind, body: this.world.getRigidBody(h), nail: hang ? { x, y: y + hang } : undefined, gone, vx: 0, vy: 0 }) })
    moths.forEach(({ h, ...m }, i) => { const [x, y] = this.level.moths[i]!; this.moths.push({ body: this.world.getRigidBody(h), home: { x, y }, ...m }) })
    if (shot) { const { h, ...s } = shot; this.shot = { body: this.world.getRigidBody(h), ...s } }
  }
  free() { this.world.free(); this.queue.free() }
}
