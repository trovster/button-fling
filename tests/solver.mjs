// The computer plays a level: `solve` for the fewest buttons, and `person` for how it goes with a less steady hand.
import { PLACES, Round, YARD, Yard } from './yard.mjs'

const ANGLES = Array.from({ length: 30 }, (_, i) => 2 + i * 2.5), SPEEDS = [20, 22.5, 25, 27, 29], WAITS = [1, 18, 50, 120]
const settle = yard => { for (let i = 0; i < 600 && !yard.calm; i++) yard.step() }

/** Every shot from here. A shot whose neighbours do well too comes first, because nobody aims perfectly. */
function shots(level, from, waits) {
  const grid = ANGLES.map(() => SPEEDS.map(() => [])), all = [], kind = level.coats?.includes(from.plays.length) ? 'coat' : 'small'
  ANGLES.forEach((angle, a) => SPEEDS.forEach((speed, s) => {
    const fly = new Yard(level, undefined, from.saved); fly.fling(angle, speed, kind)
    while (fly.shot && fly.shot.touched < 0) fly.step()
    const touched = fly.save(); fly.free()
    waits.forEach((wait, w) => {
      const yard = new Yard(level, undefined, touched)
      while (yard.shot && yard.left) { if (yard.shot.touched >= 0 && yard.shot.age - yard.shot.touched >= wait) yard.tug(); yard.step() }
      if (yard.left) settle(yard)
      const shot = { a, s, w, left: yard.left, plays: [...from.plays, [angle, speed, wait]], saved: yard.left ? yard.save() : undefined }
      grid[a][s][w] = shot; all.push(shot); yard.free()
    })
  }))
  for (const o of all) { const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, s]) => grid[o.a + a]?.[o.s + s]?.[o.w].left ?? from.left); o.near = near.reduce((a, b) => a + b, 0) / 4 }
  return all.sort((a, b) => a.left - b.left || a.near - b.near)
}
/**
 * The fewest buttons that the computer can do it in without a lucky shot: at least 2.5% of the last shots it tries have to win.
 * `wide` is how many ways it follows at once.
 */
export function solve(level, waits = WAITS, most = 4, wide = 4) {
  const start = new Yard(level); settle(start); let nodes = [{ saved: start.save(), left: start.left, plays: [] }], share = 0; start.free()
  for (let n = 1; n <= most; n++) {
    const next = nodes.flatMap(node => shots(level, node, waits)).sort((a, b) => a.left - b.left || a.near - b.near), won = next.filter(o => !o.left)
    if (n === 1) share = next.filter(o => o.left < level.moths.length).length / next.length
    if (won.length >= next.length * 0.025) return { plays: won[0].plays, ways: won.length / next.length, share }
    nodes = []
    for (const o of next) if (o.left && nodes.length < wide && !nodes.some(k => Math.abs(k.a - o.a) < 3 && k.w === o.w)) nodes.push(o)
  }
  return { left: nodes[0]?.left, share }
}

export const dice = seed => () => ((seed = Math.imul(seed ^ seed >>> 15, 1 | seed) + 0x6D2B79F5 | 0), ((seed ^ seed >>> 14) >>> 0) / 4294967296)
/** Aims at a moth it can see, a couple of degrees out, and tugs when it feels like it. Returns the round. */
export function person(level, par, random) {
  const round = new Round(level, par), { yard } = round, { pull, speed: k } = PLACES[level.place]
  while (round.state === 'play') {
    settle(yard); if (round.state !== 'play') break
    const left = yard.moths.filter(m => !m.gone), at = left[Math.floor(random() * left.length)]?.body.translation()
    if (!at) { round.step(); continue }
    if (!round.ready) { round.step(); continue }
    const speed = 22 + random() * 7, v = speed * k, x = at.x - YARD.mouth.x, y = at.y - YARD.mouth.y, q = v ** 4 - pull * (pull * x * x + 2 * y * v * v), high = random() < 0.35
    const angle = q < 0 ? 45 : Math.atan((v * v + (high ? 1 : -1) * Math.sqrt(q)) / (pull * x)) * 180 / Math.PI, wait = 3 + random() * 60
    round.fling(angle + (random() + random() - 1) * 4, speed + (random() - 0.5) * 1.5)
    while (yard.shot) { if (yard.shot.touched >= 0 && yard.shot.age - yard.shot.touched >= wait) round.tug(); round.step() }
  }
  return round
}
