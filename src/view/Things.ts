import { BoxGeometry, CanvasTexture, CapsuleGeometry, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, Quaternion, SRGBColorSpace, TorusGeometry, Vector3 } from 'three'
import type { Material, MeshStandardMaterial } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { hash, lerp } from '../sim/Noise.ts'
import { BUTTONS, PIECES, cosine, sine } from '../sim/Pieces.ts'
import type { Button, Kind } from '../sim/Pieces.ts'
import type { Round } from '../sim/Round.ts'
import type { Moth, Piece } from '../sim/Yard.ts'
import { plain } from './Fabric.ts'
import type { Look } from './Look.ts'
import { Maker, ball, cloth, cord, cut, hard, lathe, seam, stuff } from './Props.ts'

const TAU = Math.PI * 2, OUT = new Vector3(0, 0, 1)
export const YARN = '#ff2f45'
/** Small buttons, in the order that they're flung. */
export const COLORS = ['#ffc531', '#35b8ab', '#ff7a3c', '#7fa8ff', '#f0397a']

const made = new Map<string, Group>()
const once = (key: string, make: () => Group) => { if (!made.has(key)) made.set(key, make()); return made.get(key)!.clone() }
function painted(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h
  draw(canvas.getContext('2d')!, w, h)
  const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = 8
  return plain('#fff', { map })
}

/** Four holes, a rim, and thread through the middle. It faces the camera. */
export const button = (kind: Button, nth = 0) => once(`b${kind}${nth % COLORS.length}`, () => {
  const r = BUTTONS[kind].r / 0.6, coat = kind === 'coat', group = new Maker()
    .add(hard(coat ? '#7b3f22' : COLORS[nth % COLORS.length]!, 0.25), lathe(coat ? [[0, -0.14], [0.5, -0.14], [0.6, -0.04], [0.6, 0.1], [0.55, 0.15], [0.45, 0.13], [0.38, 0.03], [0, 0.03]] : [[0, -0.12], [0.52, -0.12], [0.6, -0.04], [0.6, 0.08], [0.55, 0.13], [0.47, 0.13], [0.41, 0.06], [0, 0.06]], 38).rotateX(Math.PI / 2))
    .add(hard('#3a2440', 0.8), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => new CylinderGeometry(0.07, 0.07, 0.17, 12).rotateX(Math.PI / 2).translate(x! * 0.15, y! * 0.15, -0.01)))
    .add(cloth('felt', YARN, 2), ...[-1, 1].map(s => new CapsuleGeometry(0.034, 0.4, 3, 6).rotateZ(s * Math.PI / 4).translate(0, 0, coat ? 0.05 : 0.08)))
  if (coat) group.add(hard('#c98a4b', 0.25), new TorusGeometry(0.5, 0.045, 8, 40).translate(0, 0, 0.13))
  const g = group.build(); g.scale.set(r, r, r * 1.25)
  const root = new Group(); root.add(g); return root
})

let marks: MeshStandardMaterial, label: MeshStandardMaterial, buttons: MeshStandardMaterial
const DEEP = 1.9
const MAKE: Record<Kind, (color: string, nth: number) => Group> = {
  /** Standing up, wound with thread. */
  reel: color => new Maker().add(cloth('wood', '#dcab6e', 1), lathe([[0, -1], [0.64, -1], [0.7, -0.95], [0.7, -0.84], [0.62, -0.76], [0.4, -0.7]], 32), lathe([[0.4, 0.7], [0.62, 0.76], [0.7, 0.84], [0.7, 0.95], [0.64, 1], [0, 1]], 32))
    .add(cloth('cord', color, 1.3), lathe([[0.4, -0.74], [0.56, -0.7], [0.59, -0.35], [0.57, 0], [0.6, 0.35], [0.56, 0.7], [0.4, 0.74]], 32)).build(),
  /** Lying down, so that it rolls. */
  wheel: color => new Maker().add(cloth('wood', '#dcab6e', 1), ...[-1, 1].map(s => lathe([[0.2, -0.12], [0.95, -0.12], [1, -0.08], [1, 0.08], [0.95, 0.12], [0.2, 0.12]], 40).rotateX(Math.PI / 2).translate(0, 0, s * 0.74)))
    .add(cloth('cord', color, 1.3), lathe([[0.2, -0.64], [0.78, -0.6], [0.81, -0.3], [0.79, 0], [0.82, 0.3], [0.78, 0.6], [0.2, 0.64]], 36).rotateX(Math.PI / 2)).add(hard('#4a2f1c', 0.8), new CylinderGeometry(0.21, 0.21, 1.74, 18).rotateX(Math.PI / 2))
    .add(cloth('felt', '#e8563f', 2), ...[0, 1, 2, 3, 4].map(i => ball(0.1, 10).scale(1, 1, 0.4).translate(Math.cos(i / 5 * TAU) * 0.6, Math.sin(i / 5 * TAU) * 0.6, 0.87))).build(),
  ruler: () => {
    marks ??= painted(1280, 128, (c, w, h) => {
      c.fillStyle = '#eebb58'; c.fillRect(0, 0, w, h)
      for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(${i % 3 ? '120,70,20' : '255,235,170'},${0.05 + 0.06 * hash(i, 1, 5)})`; c.fillRect(0, hash(i, 2, 5) * h, w, 1 + hash(i, 3, 5) * 3) }
      c.fillStyle = '#3a2414'
      for (let i = 0; i <= 80; i++) c.fillRect(i * w / 80 - 2, 0, 4, i % 10 === 0 ? 62 : i % 5 === 0 ? 46 : 30)
      c.font = '700 56px Grandstander Variable, sans-serif'; c.textAlign = 'center'
      for (let i = 1; i < 8; i++) c.fillText(String(i), i * w / 8, 116)
    })
    const wood = cloth('wood', '#eebb58', 1), { w, h } = PIECES.ruler, box = new Mesh(new RoundedBoxGeometry(w * 2, h * 2, DEEP, 3, 0.07), [wood, wood, wood, wood, marks, wood]), group = new Group()
    box.castShadow = box.receiveShadow = true; group.add(box); return group
  },
  cushion: (color, nth) => {
    const { w, h } = PIECES.cushion, g = new RoundedBoxGeometry(w * 2, h * 2, DEEP + 0.3, 8, 0.34), p = g.getAttribute('position')
    // Fattest in the middle, with four corners.
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) / w, z = p.getZ(i) / 1.1, k = 0.72 + 0.28 * Math.cos(x * 1.45) * Math.cos(z * 1.2); p.setY(i, p.getY(i) * k * 1.04) }
    g.computeVertexNormals(); stuff(g, 0.02, 3)
    const edge = (['felt', 'knit', 'cord'] as const)[nth % 3]!
    return new Maker().add(cloth(edge, color, 1.4), g).add(cloth('cord', '#fff3dc', 2), cord([[-w, 0, 1.05], [-w * 0.5, 0, 1.17], [0, 0, 1.2], [w * 0.5, 0, 1.17], [w, 0, 1.05]], 0.05)).add(hard('#fff3dc', 0.3), ball(0.16, 14).scale(1, 0.4, 1).translate(0, h, 0)).build()
  },
  box: () => {
    label ??= painted(512, 384, (c, w, h) => {
      c.fillStyle = '#ffd34d'; c.fillRect(0, 0, w, h); c.fillStyle = '#d8303f'; c.fillRect(18, 18, w - 36, h - 36); c.strokeStyle = '#fff3dc'; c.lineWidth = 6; c.setLineDash([20, 13]); c.strokeRect(36, 36, w - 72, h - 72); c.setLineDash([])
      c.translate(w / 2, h * 0.43); c.fillStyle = '#ffd34d'
      c.beginPath(); for (let i = 0; i < 24; i++) { const r = i % 2 ? 62 : 104, a = i / 24 * TAU; c.lineTo(Math.cos(a) * r, Math.sin(a) * r) } c.fill()
      c.fillStyle = '#5a1f2a'; c.fillRect(-8, -34, 16, 100); c.beginPath(); c.ellipse(0, -44, 21, 29, 0, 0, TAU); c.fill()
      c.fillStyle = '#fff3dc'; c.font = '800 60px Grandstander Variable, sans-serif'; c.textAlign = 'center'; c.fillText('MATCHES', 0, 146)
    })
    const card = plain('#c98a4b', { roughness: 0.9 }), strike = plain('#4a2a2a', { roughness: 1 }), { w, h } = PIECES.box, box = new Mesh(new RoundedBoxGeometry(w * 2, h * 2, DEEP - 0.1, 2, 0.05), [card, card, strike, card, label, card]), group = new Group()
    box.castShadow = box.receiveShadow = true; group.add(box); return group
  },
  tin: () => {
    buttons ??= painted(1024, 360, (c, w, h) => {
      c.fillStyle = '#2f6f9f'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffc531'; c.fillRect(0, 10, w, 12); c.fillRect(0, h - 22, w, 12)
      COLORS.forEach((color, i) => { for (const [x, y] of [[90 + i * 26, 100 + (i % 2) * 130], [w - 90 - i * 26, 230 - (i % 2) * 130]] as const) { c.fillStyle = color; c.beginPath(); c.arc(x, y, 38, 0, TAU); c.fill(); c.fillStyle = '#1d3a50'; for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) { c.beginPath(); c.arc(x + a * 10, y + b * 10, 5, 0, TAU); c.fill() } } })
      c.fillStyle = '#fff3dc'; c.font = '800 118px Grandstander Variable, sans-serif'; c.textAlign = 'center'; c.fillText('BUTTONS', w / 2, 222)
    })
    const group = new Maker().add(hard('#2f6f9f', 0.35, 0.3), lathe([[0, -1], [1.42, -1], [1.47, -0.95], [1.47, 0.62], [1.4, 0.66]], 44)).add(hard('#ffc531', 0.32, 0.35), lathe([[1.42, 0.6], [1.5, 0.6], [1.5, 0.92], [1.44, 1], [0, 1]], 44)).build()
    const wrap = new Mesh(new CylinderGeometry(1.485, 1.485, 1.3, 40, 1, true, -1.25, 2.5).translate(0, -0.18, 0), buttons); wrap.receiveShadow = true; group.add(wrap)
    return group
  },
}

/** It lives in other people's jumpers, and it's cross. */
export function moth() {
  const root = new Group(), fur = cloth('felt', '#9a8270', 3)
  root.add(new Maker().add(fur, stuff(ball(0.3, 24).scale(0.85, 1.15, 0.8), 0.02, 9, 0.015)).add(cloth('felt', '#efe0c4', 2), stuff(ball(0.25, 20).scale(1.15, 0.6, 1), 0.02, 9, 0.02).translate(0, 0.15, 0.03))
    .add(hard('#ffffff', 0.3), ...[-1, 1].map(s => ball(0.12, 16).translate(s * 0.12, 0.3, 0.22))).add(hard('#1c1730', 0.2), ...[-1, 1].map(s => ball(0.055, 12).translate(s * 0.1 - 0.015, 0.29, 0.325)))
    .add(fur, ...[-1, 1].map(s => new BoxGeometry(0.2, 0.05, 0.06).rotateZ(s * 0.45).translate(s * 0.13, 0.43, 0.28)))
    .add(cloth('felt', '#5d4a40', 2), ...[-1, 1].map(s => cord([[s * 0.06, 0.36, 0.1], [s * 0.16, 0.54, 0.12], [s * 0.34, 0.6, 0.12]], 0.022)), ...[-1, 1].map(s => ball(0.045, 8).translate(s * 0.35, 0.6, 0.12)))
    .add(hard('#ffffff', 0.3), ...[-1, 1].map(s => cut([[-0.035, 0], [0.035, 0], [0, -0.1]], 0.03, 0.005).translate(s * 0.05, 0.18, 0.3))).build())
  for (const s of [-1, 1]) {
    const wing = new Group(), side = (points: [number, number][]) => points.map(([x, y]) => [x * s, y] as [number, number])
    wing.add(new Maker().add(cloth('felt', '#d9c3a6', 1), cut(side([[0, 0.1], [0.3, 0.42], [0.7, 0.52], [0.8, 0.32], [0.6, 0.02], [0, -0.02]]), 0.08, 0.03)).add(cloth('felt', '#b0937a', 1), cut(side([[0, 0.02], [0.52, -0.02], [0.56, -0.25], [0.34, -0.42], [0.1, -0.22]]), 0.08, 0.03).translate(0, 0, -0.04))
      .add(cloth('felt', '#fff3dc', 2), seam([[s * 0.12, 0.13, 0.05], [s * 0.36, 0.35, 0.05], [s * 0.68, 0.42, 0.05]], 0.13, 0.018)).add(cloth('felt', '#e8563f', 2), ball(0.09, 14).scale(1, 1, 0.35).translate(s * 0.57, 0.28, 0.04)).build())
    wing.position.set(s * 0.14, 0.02, -0.04); root.add(wing)
  }
  return root
}

interface Place { x: number; y: number; r: number }
interface Drawn { root: Group; body: Piece | Moth; now: Place; was: Place }
const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3()

/** Stitches along a path, a few at a time. */
export class Stitches {
  readonly mesh: InstancedMesh
  constructor(color: string, count: number, thick = 0.1, glow = 0.25) {
    this.mesh = new InstancedMesh(new CapsuleGeometry(thick, 0.36, 3, 8).rotateZ(Math.PI / 2), hard(color, 0.9, 0, glow), count); this.mesh.instanceMatrix.setUsage(DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.count = 0
  }
  show(points: { x: number; y: number }[], every: number, z: number, shrink = 0) {
    let n = 0, due = every * 0.5
    for (let i = 1; i < points.length && n < this.mesh.instanceMatrix.count; i++) {
      const a = points[i - 1]!, b = points[i]!, long = Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2)
      while (due < long && n < this.mesh.instanceMatrix.count) { const t = due / long, k = 1 - shrink * n / this.mesh.instanceMatrix.count; this.mesh.setMatrixAt(n++, m.compose(p.set(lerp(a.x, b.x, t), lerp(a.y, b.y, t), z), q.setFromAxisAngle(OUT, Math.atan2(b.y - a.y, b.x - a.x)), s.setScalar(k))); due += every }
      due -= long
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true
  }
}

const NODES = 34
/** The yarn between Spool and a button: a chain of points that sags, lies on the ground, and snaps straight when it's tugged. */
export class Yarn {
  readonly mesh = new InstancedMesh(new CylinderGeometry(0.075, 0.075, 1, 7).rotateZ(Math.PI / 2), cloth('cord', YARN, 3, 0.25), NODES - 1)
  /** Arrowheads that run back along it to Spool, whenever it can be tugged. */
  readonly arrows = new InstancedMesh(mergeGeometries([-1, 1].map(k => new CapsuleGeometry(0.13, 0.62, 3, 8).rotateZ(-k * Math.PI / 4).translate(0, k * 0.21, 0)))!, hard('#fff8e6', 0.9, 0, 0.6), 24)
  private at = Array.from({ length: NODES }, () => ({ x: 0, y: 0, px: 0, py: 0 }))
  private long = 0
  constructor() { this.arrows.frustumCulled = false; this.arrows.count = 0; this.mesh.instanceMatrix.setUsage(DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.visible = false }
  start(x: number, y: number) { for (const n of this.at) Object.assign(n, { x, y, px: x, py: y }); this.long = 0; this.mesh.visible = true }
  stop() { this.mesh.visible = false }
  /** `time` moves the arrows along. Without it, there are none. */
  point(time?: number) {
    const { arrows, at } = this, end = NODES - 1, gap = 2.3; let n = 0
    if (time !== undefined) for (let d = 0.9 + time * 5 % gap; d < this.long - 1.5 && n < arrows.instanceMatrix.count; d += gap) {
      const f = (1 - d / this.long) * end, i = Math.floor(f), a = at[i]!, b = at[i + 1]!
      arrows.setMatrixAt(n++, m.compose(p.set(lerp(a.x, b.x, f - i), Math.max(0.5, lerp(a.y, b.y, f - i)), 1.45), q.setFromAxisAngle(OUT, Math.atan2(b.y - a.y, b.x - a.x)), s.setScalar(1)))
    }
    arrows.count = n; arrows.instanceMatrix.needsUpdate = true
  }
  update(from: { x: number; y: number }, to: { x: number; y: number }, taut: boolean, pull: number, dt: number) {
    if (!this.mesh.visible || !dt) return
    const { at } = this, end = NODES - 1, direct = Math.sqrt((to.x - from.x) ** 2 + (to.y - from.y) ** 2)
    this.long = taut ? lerp(this.long, direct, 1 - Math.exp(-dt * 16)) : Math.max(this.long, direct * 1.03); this.long = Math.max(this.long, direct)
    const each = this.long / end
    for (let step = 0; step < 2; step++) {
      for (const n of at) { const vx = (n.x - n.px) * 0.985, vy = (n.y - n.py) * 0.985; n.px = n.x; n.py = n.y; n.x += vx; n.y += vy - pull * (dt / 2) ** 2 }
      for (let k = 0; k < 14; k++) {
        Object.assign(at[0]!, from); Object.assign(at[end]!, to)
        for (let i = 0; i < end; i++) {
          const a = at[i]!, b = at[i + 1]!, dx = b.x - a.x, dy = b.y - a.y, l = Math.sqrt(dx * dx + dy * dy) || 1e-6, off = Math.max(0, l - each) / l / 2
          a.x += dx * off; a.y += dy * off; b.x -= dx * off; b.y -= dy * off
        }
      }
      for (const n of at) if (n.y < 0.09) { n.y = 0.09; n.px = n.x }
    }
    Object.assign(at[0]!, from); Object.assign(at[end]!, to)
    for (let i = 0; i < end; i++) {
      const a = at[i]!, b = at[i + 1]!, l = Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2)
      this.mesh.setMatrixAt(i, m.compose(p.set((a.x + b.x) / 2, (a.y + b.y) / 2, 1.12), q.setFromAxisAngle(OUT, Math.atan2(b.y - a.y, b.x - a.x)), s.set(l + 0.05, 1, 1)))
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

/** Everything that can be knocked over, and whoever lives in it. */
export class Things {
  readonly root = new Group()
  private drawn: Drawn[] = []
  private gone = new Map<Moth, { x: number; y: number; at: number; way: number }>()
  private shot = { now: { x: 0, y: 0, r: 0 }, was: { x: 0, y: 0, r: 0 } }
  private round: Round

  constructor(round: Round, look: Look) {
    this.round = round
    const { pieces, moths, level } = round.yard, string: Material = hard('#fff3dc', 0.9)
    pieces.forEach((piece, i) => {
      const { kind, nail } = piece, color = look.threads[i % look.threads.length]!, root = new Group(); root.add(once(`${kind}${color}${i % 3}`, () => MAKE[kind](color, i)))
      if (nail) {
        // It swings from its nail all of a piece, so the string is part of it.
        const [, , , angle = 0, hang = 0] = level.parts[i]!, end = [hang * sine(angle), hang * cosine(angle)] as const, { w, h } = PIECES[kind], from: [number, number][] = angle ? [[w, 0]] : [[-w * 0.8, h], [w * 0.8, h]]
        for (const [x, y] of from) { const l = Math.sqrt((end[0] - x) ** 2 + (end[1] - y) ** 2), line = new Mesh(new CylinderGeometry(0.05, 0.05, l, 6).rotateZ(Math.atan2(end[1] - y, end[0] - x) - Math.PI / 2).translate((x + end[0]) / 2, (y + end[1]) / 2, 0), string); line.castShadow = true; root.add(line) }
        const up = new Mesh(new CylinderGeometry(0.05, 0.05, 50, 6).translate(0, 25, 0), string), peg = new Maker().add(cloth('wood', '#e2b678', 1), ...[-1, 1].map(d => cut([[0.02 * d, -0.6], [0.24 * d, -0.5], [0.2 * d, 0.2], [0.27 * d, 0.7], [0.1 * d, 0.75], [0.02 * d, 0.5]], 0.34, 0.03))).add(hard('#c3cad3', 0.25, 0.9), new TorusGeometry(0.17, 0.05, 8, 20).translate(0, 0.1, 0.19)).build()
        for (const o of [up, peg]) { o.position.set(nail.x, nail.y, 0); this.root.add(o) }
      }
      this.add(root, piece)
    })
    for (const body of moths) { const root = moth(); root.scale.setScalar(1.5); this.add(root, body) }
  }
  private add(root: Group, body: Piece | Moth) { this.root.add(root); const { x, y } = body.body.translation(), r = body.body.rotation(); this.drawn.push({ root, body, now: { x, y, r }, was: { x, y, r } }) }
  /** After each step of the rules: where everything is, and where it was. */
  sync() {
    const read = (o: { now: Place; was: Place }, body: { translation(): { x: number; y: number }; rotation(): number }) => { o.was = o.now; const { x, y } = body.translation(); o.now = { x, y, r: body.rotation() } }
    for (const d of this.drawn) if (!d.body.gone) read(d, d.body.body)
    const { shot } = this.round.yard; if (shot) { if (shot.age <= 1) { const { x, y } = shot.body.translation(); this.shot.now = { x, y, r: 0 } } read(this.shot, shot.body) }
  }
  /** Where the button is, between the last two steps. */
  button(t: number): Place { const { was, now } = this.shot; return { x: lerp(was.x, now.x, t), y: lerp(was.y, now.y, t), r: lerp(was.r, now.r, t) } }
  /** It leaves in a huff. */
  shoo(moth: Moth, x: number, y: number, time: number) { this.gone.set(moth, { x, y, at: time, way: this.gone.size % 2 ? -1 : 1 }) }

  update(t: number, time: number, calm: boolean) {
    const at = this.round.yard.shot && this.button(t)
    this.drawn.forEach(({ root, body, was, now }, i) => {
      const left = 'home' in body ? this.gone.get(body) : undefined
      if (left) {
        const age = time - left.at, k = Math.min(1, age / 0.25)
        root.visible = age < 2.6
        root.position.set(left.x + left.way * (age * age * 2.4 + (calm ? 0 : 0.5 * Math.sin(age * 9))), left.y + 7 * age + age * age * 1.5, 1.2 * k + age); root.rotation.set(0, left.way * 0.7 * k, -left.way * 0.25 * k); root.scale.setScalar(1.5 * (1 + 0.1 * k))
        this.wings(root, Math.sin(age * 46) * 0.9)
        return
      }
      root.visible = !body.gone
      if (body.gone) return
      root.position.set(lerp(was.x, now.x, t), lerp(was.y, now.y, t), 0); root.rotation.z = lerp(was.r, now.r, t)
      if ('home' in body) {
        // They shuffle about, and flap when something's coming.
        const near = at ? Math.max(0, 1 - Math.sqrt((at.x - now.x) ** 2 + (at.y - now.y) ** 2) / 9) : 0
        this.wings(root, calm ? 0 : 0.14 * Math.sin(time * 1.9 + i * 2) + near * 0.8 * Math.sin(time * 34)); root.rotation.y = calm ? 0 : 0.16 * Math.sin(time * 0.8 + i * 1.7); root.position.z = 0.15
      }
    })
  }
  private wings(root: Group, open: number) { root.children[1]!.rotation.y = -open - 0.5; root.children[2]!.rotation.y = open + 0.5 }
  /** What a piece is made of, for the scraps that fly off it. */
  static scraps: Record<Kind, string[]> = { reel: ['#dcab6e', '#fff3dc'], wheel: ['#dcab6e', '#fff3dc'], ruler: ['#eebb58', '#fff3dc'], cushion: ['#ffffff', '#fff3dc'], box: ['#d8303f', '#ffd34d', '#fff3dc', '#c98a4b'], tin: ['#ffc531', '#7fa8ff'] }
  dispose() { this.root.clear() }
}
