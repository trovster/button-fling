import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, Group, Mesh } from 'three'
import type { Material, Object3D } from 'three'
import { hash, lerp } from '../sim/Noise.ts'
import { fabric, plain, sew } from './Fabric.ts'
import type { Stitch } from './Fabric.ts'
import type { Layer, Look } from './Look.ts'
import { cut, drape, hard, prop } from './Props.ts'
import { FAR } from './Stage.ts'

const TAU = Math.PI * 2
/** The front and back of the ground, how far it goes on to the left and below, and where it ends on the right. */
export const FRONT = 2.1, BACK = -3.4
const PAST = 40, DOWN = 40, WIDE = 60

/** The flap of trim that hangs over the front of the land. */
function flap(wide: number, how: Look['land']['hem'], seed: number) {
  const points: [number, number][] = [[0, 0], [wide, 0]], count = Math.max(1, Math.round(wide / (how === 'fringe' ? 0.25 : how === 'drip' ? 0.5 : 0.62))), w = wide / count
  for (let i = count - 1; i >= 0; i--) {
    const x = i * w
    if (how === 'zigzag') points.push([x + w, -0.3], [x + w / 2, -0.62])
    else if (how === 'fringe') points.push([x + w * 0.85, -0.34], [x + w * 0.8, -0.62], [x + w * 0.25, -0.62], [x + w * 0.2, -0.34])
    else { const long = how === 'drip' ? 0.2 + 0.5 * hash(i, seed, 4) : 0.26; for (let k = 0; k <= 6; k++) { const a = (k / 6) * Math.PI; points.push([x + w / 2 + Math.cos(a) * w * 0.49, -0.34 - Math.sin(a) * long]) } }
  }
  points.push([0, -0.3])
  return cut(points, 0.13, 0.04)
}

const height = (layer: Layer, x: number) => layer.waves.reduce((y, [h, length, start]) => y + h * Math.sin((x / length) * TAU + start), layer.y)
/** The rounded edge of a sheet of fabric, from the back over the top and down the front: how far back, how far down, and which way it faces. */
const EDGE = [[14, 0, 0], [0.8, 0, 0], [0.45, 0.05, 0.35], [0.15, 0.25, 0.8], [0, 0.6, 1.4], [0, 1.4, Math.PI / 2], [0, 34, Math.PI / 2]] as const
function sheet(layer: Layer, from: number, to: number) {
  const steps = Math.ceil((to - from) / 1.25), rows = EDGE.length, position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = []
  for (let i = 0; i <= steps; i++) {
    const x = lerp(from, to, i / steps), y = height(layer, x), slope = (height(layer, x + 0.1) - height(layer, x - 0.1)) / 0.2
    let along = 0
    EDGE.forEach(([back, down, face], r) => {
      if (r) along += Math.hypot(EDGE[r - 1]![0] - back, EDGE[r - 1]![1] - down)
      const ny = Math.cos(face), nz = Math.sin(face), n = Math.hypot(slope * ny, ny, nz)
      position.push(x, y - down, layer.z - (layer.z > 0 ? back * 0.05 : back)); normal.push(-slope * ny / n, ny / n, nz / n); uv.push(x / layer.scale, -along / layer.scale)
    })
    if (i) for (let r = 1; r < rows; r++) { const a = (i - 1) * rows + r - 1, b = i * rows + r - 1; index.push(a, a + 1, b, b, a + 1, b + 1) }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(index)
  return g
}

/** Everything that never moves in one of the places: the ground, and what's in front and behind. */
export class Scenery {
  readonly root = new Group()
  private hanging: { root: Object3D; phase: number }[] = []
  private own: { dispose(): void }[] = []

  constructor(look: Look, seed: number) {
    const { land } = look, long = PAST * 2 + WIDE, middle = WIDE / 2, body = fabric(land.fabric, land.color, { tile: 1 / land.scale }), trim = fabric(land.trim, land.top, { tile: 1 / 2.4 }), thread = plain(land.thread, { roughness: 0.9 })
    this.own.push(body, trim, thread)
    const add = (g: BufferGeometry, material: Material) => { const mesh = new Mesh(g, material); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; this.own.push(g); this.root.add(mesh); return mesh }
    const rnd = (n: number, k: number) => hash(n, k, seed)
    add(drape(new BoxGeometry(long, DOWN, FRONT - BACK).translate(middle, -0.1 - DOWN / 2, (FRONT + BACK) / 2)), body)
    add(drape(new BoxGeometry(long, 0.14, FRONT - BACK + 0.12).translate(middle, -0.07, (FRONT + BACK) / 2)), trim); add(flap(long, land.hem, seed).translate(-PAST, 0, FRONT + 0.1), trim)
    const stitches = Array.from({ length: Math.round(long / 0.8) }, (_, i) => ({ x: -PAST + (i + 0.5) * 0.8, y: -0.23, z: FRONT + 0.18, angle: 0.12 * (hash(i, 1, 7) - 0.5), length: 0.46 })), sewn = sew(stitches, thread, 0.5); this.own.push(sewn); this.root.add(sewn)

    look.layers.forEach((layer, l) => {
      const far = !!layer.far, reach = PAST + (layer.z < 0 ? -layer.z * 1.4 : 0), from = -reach, to = WIDE + reach, cloth = fabric(layer.fabric, layer.color), mesh = add(sheet(layer, from, to), cloth)
      this.own.push(cloth)
      mesh.castShadow = false; mesh.receiveShadow = !far; mesh.frustumCulled = false
      if (far) mesh.layers.set(FAR)
      if (layer.stitch) {
        const every = far ? 2.6 : 1.5, line: Stitch[] = []
        for (let x = from + every / 2; x < to; x += every) {
          const dy = height(layer, x + 0.3) - height(layer, x - 0.3), k = Math.round(x * 10)
          line.push({ x, y: height(layer, x) - (far ? 1.3 : 0.8) + 0.06 * (hash(k, l, 3) - 0.5), z: layer.z + 0.03, angle: Math.atan2(dy, 0.6) + 0.16 * (hash(k, l, 4) - 0.5), length: far ? 1.5 : 0.8 })
        }
        const material = plain(layer.stitch, { roughness: 0.9 }), row = sew(line, material, far ? 1.7 : 1)
        this.own.push(row, material); this.root.add(row); if (far) row.layers.set(FAR)
      }
      const { props } = layer
      if (props) for (let x = from, n = 0; x < to; x += props.every * (0.65 + 0.7 * rnd(n, l + 20)), n++) {
        if (!far && x > 14 && x < 46) continue // nothing near behind the buildings, so that they stand out
        const size = (props.size ?? 1) * (0.8 + 0.4 * rnd(n, l + 30))
        this.place(prop(props.names[Math.floor(rnd(n, l + 40) * props.names.length)]!), x, height(layer, x) - 0.12 + (props.lift ?? 0), layer.z - (props.back ?? 2) - rnd(n, l + 50) * 2, size, (rnd(n, l + 60) - 0.5) * 0.7, far)
      }
    })
    const { hangs } = look, string = new CylinderGeometry(0.03, 0.03, 60, 5).translate(0, 30, 0); this.own.push(string)
    for (const [name, x, y, z, size] of hangs) {
      const swing = new Group(), thing = prop(name), line = new Mesh(string, hard('#fff3dc', 0.9)), long = 40
      thing.scale.setScalar(size); thing.position.y = -long; line.position.y = -long + size * 0.8; line.frustumCulled = false; swing.add(thing, line)
      this.place(swing, x, y + long, z, 1, 0, z < -20); this.hanging.push({ root: swing, phase: x * 1.7 })
    }
  }
  private place(root: Object3D, x: number, y: number, z: number, size: number, turn: number, far = false) {
    root.position.set(x, y, z); root.scale.setScalar(size); root.rotation.y = turn
    if (far) root.traverse(o => { o.layers.set(FAR); o.castShadow = false })
    this.root.add(root)
  }
  update(time: number, calm: boolean) { if (!calm) for (const h of this.hanging) h.root.rotation.z = 0.012 * Math.sin(time * 0.7 + h.phase) }
  dispose() { for (const o of this.own) o.dispose(); this.root.clear() }
}
