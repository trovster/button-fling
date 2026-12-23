import type { Button, Level } from './Pieces.ts'
import { STEP, Yard } from './Yard.ts'
import type { Event } from './Yard.ts'

/** How many more buttons you get than the computer needed. */
export const SPARE = 2
/** `[degrees, metres a second, steps from the first touch to the tug]` */
export type Play = [angle: number, speed: number, wait: number]

/** One go at a level: the buttons that are left, and how it ends. */
export class Round {
  readonly yard: Yard
  readonly par: number
  /** The buttons that are left, the next one first. */
  readonly buttons: Button[]
  used = 0
  state: 'play' | 'won' | 'lost' = 'play'
  private waited = 0

  constructor(level: Level, par: number, tell?: (event: Event) => void) {
    this.par = par; this.yard = new Yard(level, tell)
    this.buttons = Array.from({ length: par + SPARE }, (_, i) => level.coats?.includes(i) ? 'coat' : 'small')
  }
  /** Whether another button can go. */
  get ready() { return this.state === 'play' && !this.yard.shot && this.buttons.length > 0 }
  /** Three for doing it in as few as the computer, two for one more, and one for any other way. */
  get stars() { return this.state !== 'won' ? 0 : this.used <= this.par ? 3 : this.used === this.par + 1 ? 2 : 1 }

  fling(angle: number, speed: number) {
    if (!this.ready) return false
    this.yard.fling(angle, speed, this.buttons.shift()); this.used++; this.waited = 0
    return true
  }
  tug() { return this.yard.tug() }
  step() {
    const { yard } = this
    yard.step()
    if (this.state !== 'play') return
    // The last moth may leave long after the last button has stopped.
    if (!yard.left) this.state = 'won'
    else if (!this.buttons.length && !yard.shot) { this.waited += STEP; if (yard.calm || this.waited > 6) this.state = 'lost' }
  }
  /** Plays shots that were written down, each as soon as everything has stopped. Says whether it was won. */
  replay(plays: Play[]) {
    for (const [angle, speed, wait] of plays) {
      for (let i = 0; i < 600 && !this.yard.calm && this.state === 'play'; i++) this.step()
      if (!this.fling(angle, speed)) break
      while (this.yard.shot && this.state === 'play') { const { shot } = this.yard; if (shot.touched >= 0 && shot.age - shot.touched >= wait) this.tug(); this.step() }
    }
    for (let i = 0; i < 600 && this.state === 'play'; i++) this.step()
    return this.state === 'won'
  }
  free() { this.yard.free() }
}
