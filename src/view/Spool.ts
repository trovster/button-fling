import { BoxGeometry, CapsuleGeometry, CylinderGeometry, Group, SphereGeometry, TorusGeometry } from 'three'
import { YARD } from '../sim/Yard.ts'
import { Maker, ball, cloth, cord, cut, hard, hem, lathe } from './Props.ts'
import { YARN } from './Things.ts'

const TAU = Math.PI * 2
export type Mood = 'open' | 'happy' | 'sad' | 'wide'
/** How far along the barrel its end is. */
export const BARREL = 1.25

/** A cotton reel on its side with one big eye, a tin cannon on top, and a handle that winds the yarn back in. */
export class Spool {
  readonly root = new Group()
  /** Things that sit in the barrel go in here: x runs along it. */
  readonly barrel = new Group()
  private body = new Group()
  private pupil = new Group()
  private lids: Group[] = []
  private mouths = new Map<Mood, Group>()
  private arms: Group[] = []
  private crank = new Group()
  private gaze = { x: 0.3, y: 0 }
  private blink = 2
  private kick = 0
  private wound = 0
  private hop = 0

  constructor() {
    const wood = cloth('wood', '#e0b078', 1), tin = hard('#cfd8e0', 0.3, 0.35), brass = hard('#f2b93b', 0.3, 0.35)
    // The reel, facing the camera.
    const flange = (z: number) => lathe([[0, -0.14], [1.14, -0.14], [1.22, -0.07], [1.22, 0.07], [1.14, 0.14], [0, 0.14]], 48).rotateX(Math.PI / 2).translate(0, 0, z)
    this.body.add(new Maker().add(wood, flange(0.72), flange(-0.72)).add(cloth('cord', YARN, 3), lathe([[0.3, -0.62], [0.98, -0.6], [1.02, -0.3], [0.99, 0], [1.03, 0.3], [0.98, 0.6], [0.3, 0.62]], 40).rotateX(Math.PI / 2))
      .add(cloth('felt', '#fff3dc', 2), hem(1.07, 0, 30, 0.1, 0.025, true).rotateX(Math.PI / 2).translate(0, 0, 0.87))
      .add(brass, new TorusGeometry(0.6, 0.075, 12, 44).translate(0, 0.17, 0.9)).add(hard('#ffffff', 0.25), ball(0.58, 32).scale(1, 1, 0.42).translate(0, 0.17, 0.87))
      .add(cloth('felt', '#ff8f8a', 2), ...[-1, 1].map(s => ball(0.17, 14).scale(1.1, 0.8, 0.25).translate(s * 0.78, -0.36, 0.87))).build())
    this.pupil.add(new Maker().add(hard('#1f8a86', 0.25), ball(0.31, 24).scale(1, 1, 0.3)).add(hard('#14122a', 0.15), ball(0.19, 20).scale(1, 1, 0.35).translate(0, 0, 0.06)).add(hard('#ffffff', 0.2, 0, 0.4), ball(0.07, 12).scale(1, 1, 0.5).translate(0.1, 0.12, 0.12)).build())
    this.pupil.position.set(0, 0.17, 1.08); this.body.add(this.pupil)
    // Two halves of a tin lid, turned to open and shut.
    for (const side of [1, -1]) {
      const lid = new Group(); lid.add(new Maker().add(tin, new SphereGeometry(0.63, 32, 12, 0, TAU, 0, Math.PI / 2).scale(1, side, 0.46)).build()); lid.position.set(0, 0.17, 0.87); lid.rotation.order = 'XYZ'; this.lids.push(lid); this.body.add(lid)
    }
    const line = hard('#5a2a1c', 0.7), mouth = (mood: Mood, ...points: [number, number][]) => { const g = new Maker().add(line, cord(points.map(([x, y]) => [x, y, 0.9] as [number, number, number]), 0.04)).build(); this.mouths.set(mood, g); this.body.add(g) }
    mouth('open', [-0.26, -0.62], [0, -0.72], [0.26, -0.62]); mouth('sad', [-0.24, -0.76], [0, -0.64], [0.24, -0.76])
    const grin = new Maker().add(hard('#7a1f2a', 0.6), ball(0.3, 20).scale(1, 0.62, 0.2).translate(0, -0.7, 0.88)).add(cloth('felt', '#ff8f8a', 2), ball(0.16, 14).scale(1.1, 0.5, 0.25).translate(0, -0.79, 0.92)).build(), gasp = new Maker().add(hard('#7a1f2a', 0.6), ball(0.13, 16).scale(1, 1.15, 0.3).translate(0, -0.7, 0.88)).build()
    this.mouths.set('happy', grin); this.mouths.set('wide', gasp); this.body.add(grin, gasp)
    // Little wheels, a pin for an aerial, and the saddle for the cannon.
    const wheels = new Maker().add(hard('#35b8ab', 0.3), ...[-0.72, 0.72].flatMap(x => [-0.72, 0.72].map(z => new CylinderGeometry(0.3, 0.3, 0.3, 24).rotateX(Math.PI / 2).translate(x, 0.3, z)))).add(brass, ...[-0.72, 0.72].map(x => ball(0.1, 10).translate(x, 0.3, 0.88))).build()
    this.body.add(new Maker().add(tin, cut([[-0.75, 0.75], [0.75, 0.75], [0.42, 1.6], [-0.42, 1.6]], 0.9, 0.06), new CylinderGeometry(0.02, 0.02, 1.1, 8).rotateZ(0.42).translate(-1.05, 1.3, -0.3)).add(hard('#f0397a', 0.2), ball(0.13, 16).translate(-1.28, 1.82, -0.3)).build())
    for (const s of [-1, 1]) {
      const arm = new Group(); arm.add(new Maker().add(hard('#8f99a6', 0.4, 0.5), cord([[0, 0, 0], [s * 0.3, -0.16, 0.05], [s * 0.42, -0.5, 0.12]], 0.06)).add(cloth('felt', '#35b8ab', 2), ball(0.17, 16).scale(1, 1.1, 0.8).translate(s * 0.44, -0.62, 0.14), ball(0.08, 10).translate(s * 0.31, -0.6, 0.22)).build())
      arm.position.set(s * 1.12, -0.05, 0.62); this.arms.push(arm); this.body.add(arm)
    }
    this.crank.add(new Maker().add(brass, new CylinderGeometry(0.2, 0.2, 0.3, 18).rotateX(Math.PI / 2), new CapsuleGeometry(0.08, 0.6, 3, 10).translate(0, 0.32, 0.1)).add(hard('#d8303f', 0.3), new CapsuleGeometry(0.12, 0.3, 4, 12).rotateX(Math.PI / 2).translate(0, 0.66, 0.36)).build()); this.crank.position.set(-1.38, 0.28, 0); this.body.add(this.crank, new Maker().add(tin, new BoxGeometry(0.7, 0.22, 0.24).translate(-1.15, 0.28, -0.1)).build())
    this.body.position.y = 1.4
    // The cannon turns about the place that buttons leave from.
    const metal = lathe([[0, -1.12], [0.4, -1.08], [0.78, -0.82], [0.86, -0.5], [0.8, 0.3], [0.82, 0.9], [0.98, 1.12], [0.99, BARREL], [0.86, BARREL], [0.78, 1.05], [0.74, 0.4], [0, 0.3]], 44).rotateZ(-Math.PI / 2), band = (x: number, r: number) => new TorusGeometry(r, 0.06, 10, 40).rotateY(Math.PI / 2).translate(x, 0, 0)
    this.barrel.add(new Maker().add(tin, metal).add(brass, band(-0.5, 0.88), band(0.55, 0.83), ball(0.16, 14).translate(-1.22, 0, 0)).add(hard('#d8303f', 0.35), lathe([[0.8, 0.08], [0.875, 0.1], [0.865, 0.36], [0.8, 0.38]], 40).rotateZ(-Math.PI / 2).translate(-0.28, 0, 0)).build())
    this.barrel.position.set(YARD.mouth.x, YARD.mouth.y, 0)
    this.root.add(this.body, wheels, this.barrel)
  }
  fling() { this.kick = 1 }
  /** Where the yarn comes out. */
  get tip() { const a = this.barrel.rotation.z; return { x: this.barrel.position.x + Math.cos(a) * BARREL, y: this.barrel.position.y + Math.sin(a) * BARREL } }
  /** `angle` is in degrees, `winding` is how fast the handle turns, and `look` is what he's watching. */
  update(o: { angle: number; pull: number; winding: number; mood: Mood; look?: { x: number; y: number }; time: number; dt: number; calm: boolean }) {
    const { angle, pull, winding, mood, look, time, dt, calm } = o, k = (rate: number) => 1 - Math.exp(-dt * rate)
    this.kick *= Math.exp(-dt * 9); this.wound += winding * dt; this.crank.rotation.z = this.wound
    const turn = angle * Math.PI / 180, back = this.kick * 0.55 + pull * 0.28
    this.barrel.rotation.z += (turn - this.barrel.rotation.z) * (dt ? k(24) : 1); this.barrel.position.set(YARD.mouth.x - Math.cos(turn) * back, YARD.mouth.y - Math.sin(turn) * back, 0)
    const glad = mood === 'happy' && !calm ? 1 : 0; this.hop += (glad * Math.abs(Math.sin(time * 7)) - this.hop) * k(20)
    this.root.position.y = this.hop * 0.45
    this.body.rotation.z = (calm ? 0 : 0.035 * Math.sin(time * 1.6)) + this.kick * 0.22 + pull * 0.1 - (winding ? 0.06 * Math.sin(time * 26) : 0); this.body.position.x = -this.kick * 0.22 - pull * 0.08; this.body.scale.set(1 + this.kick * 0.06, 1 - this.kick * 0.06 + (calm ? 0 : 0.008 * Math.sin(time * 2.6)), 1)
    const to = look ? { x: look.x, y: look.y - 1.5 } : { x: 6 + 5 * Math.sin(time * 0.5), y: 1 + Math.sin(time * 0.8) }, far = Math.max(3, Math.sqrt(to.x * to.x + to.y * to.y))
    this.gaze.x += (to.x / far - this.gaze.x) * k(9); this.gaze.y += (to.y / far - this.gaze.y) * k(9)
    this.pupil.position.x = this.gaze.x * 0.22; this.pupil.position.y = 0.17 + this.gaze.y * 0.2; this.pupil.scale.setScalar(mood === 'wide' ? 0.75 : 1)
    this.blink -= dt; if (this.blink < 0) this.blink = 1.8 + Math.random() * 3.2
    // How far the lids come over: 0 is out of sight behind, and 1 is shut.
    const shut = this.blink < 0.13 ? 1 : mood === 'happy' ? 0.42 : mood === 'sad' ? 0.4 : pull > 0 ? 0.3 * pull : 0
    this.lids.forEach((lid, i) => { const now = i ? (mood === 'happy' ? 0.62 : shut === 1 ? 1 : shut * 0.7) : (mood === 'happy' ? 0.1 : shut); lid.visible = now > 0.02; lid.rotation.x = (i ? 1 : -1) * (1 - now) * 1.25 })
    for (const [name, g] of this.mouths) g.visible = name === mood
    this.arms.forEach((arm, i) => { const s = i ? 1 : -1; arm.rotation.z = s * (mood === 'happy' ? 2.2 + (calm ? 0 : 0.3 * Math.sin(time * 14 + i)) : mood === 'wide' ? 1.5 : 0.12 + 0.08 * Math.sin(time * 1.6)) + (winding && !i ? 0.5 * Math.sin(this.wound) : 0) })
  }
}
