import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { BUTTONS, PIECES, Round, SPARE, STEP, YARD, Yard, cosine, server, sine, tidy } from './yard.mjs'
after(() => server.close())

const house = [['reel', 22.2, 1], ['reel', 25.8, 1], ['ruler', 24, 2.25]]
const level = (more = {}) => ({ id: 't', name: 'Test', place: 0, parts: house, moths: [[24, 3.1]], ...more })
const run = (yard, steps) => { for (let i = 0; i < steps; i++) yard.step() }
const places = yard => yard.pieces.filter(p => !p.gone).map(p => { const { x, y } = p.body.translation(); return [x, y, p.body.rotation()] })
const land = yard => { while (yard.shot && yard.shot.touched < 0) yard.step() }

test('sines are close enough, and a button starts where it is aimed', () => {
  for (let d = 0; d <= 90; d++) { assert.ok(Math.abs(sine(d) - Math.sin(d * Math.PI / 180)) < 1e-6); assert.ok(Math.abs(cosine(d) - Math.cos(d * Math.PI / 180)) < 1e-6) }
  assert.deepEqual(tidy(33.3, 24.9), { angle: 33.5, speed: 25 }); assert.deepEqual(tidy(-9, 99), { angle: 0, speed: YARD.fast }); assert.deepEqual(tidy(89, 1), { angle: YARD.high, speed: YARD.slow })
  const yard = new Yard(level()); yard.fling(30, 24, 'coat'); const v = yard.shot.body.linvel()
  assert.ok(Math.abs(Math.hypot(v.x, v.y) - 24 * BUTTONS.coat.speed) < 1e-4 && Math.abs(v.y / v.x - Math.tan(Math.PI / 6)) < 1e-4)
})

test('a button can only be tugged once, and only after it touches something', () => {
  const yard = new Yard(level()); yard.fling(10, 27)
  assert.equal(yard.tug(), false); land(yard); assert.equal(yard.tug(), true); assert.equal(yard.tug(), false)
})

test('a tug brings the button back, and drags what is in its way', () => {
  const drop = pull => { const yard = new Yard(level({ parts: [['reel', 21, 1]], moths: [[60, 0.6]] })); yard.fling(57, 23.5); land(yard); run(yard, 45); const { x } = yard.shot.body.translation(); if (pull) yard.tug(); run(yard, 100); return [x, yard.shot?.body.translation().x ?? 0, yard.pieces[0].body.translation().x] }
  const [from, to, dragged] = drop(true), [, , left] = drop(false)
  assert.ok(from > 21 && to < from - 2, `${from} → ${to}`); assert.ok(dragged < left - 0.5, `${dragged} < ${left}`)
})

test('the same shots give the same ending, to the last digit, from the start or from a saved yard', () => {
  const play = save => { let yard = new Yard(level({ parts: [...house, ['box', 24, 3.25]], moths: [[24, 0.6]] })); yard.fling(14, 27); run(yard, 70); if (save) yard = new Yard(yard.level, undefined, yard.save()); yard.tug(); run(yard, 300); return places(yard) }
  assert.deepEqual(play(false), play(false)); assert.deepEqual(play(true), play(false))
})

test('moths leave when they are knocked, and stay through a wobble', () => {
  const seen = [], yard = new Yard(level(), e => seen.push(e.type)); run(yard, 300); assert.equal(yard.left, 1)
  yard.moths[0].body.setLinvel({ x: 2, y: 0 }, true); run(yard, 5); assert.equal(yard.left, 1)
  yard.moths[0].body.setLinvel({ x: 7, y: 0 }, true); run(yard, 1); assert.equal(yard.left, 0); assert.deepEqual(seen, ['moth'])
})

test('only matchboxes crumple, and only when hit hard', () => {
  const hit = speed => { const seen = [], yard = new Yard(level({ parts: [['box', 9, 0.75], ['reel', 11.2, 1]] }), e => seen.push(e.type)); yard.fling(0, speed); run(yard, 200); return seen.filter(t => t === 'crumple').length }
  assert.equal(hit(29), 1)
  const gentle = new Yard(level({ parts: [['box', 9, 0.75], ['tin', 9, 2.5]] })); run(gentle, 200); assert.ok(!gentle.pieces[0].gone, 'a matchbox can hold a tin')
})

test('what hangs, swings from its nail', () => {
  const yard = new Yard(level({ parts: [['cushion', 21, 4, 90, 5]], moths: [[60, 0.6]] })), [p] = yard.pieces; run(yard, 300)
  assert.ok(Math.abs(p.body.translation().x - 21) < 0.02 && Math.abs(p.body.translation().y - 4) < 0.02, 'it hangs still')
  p.body.setLinvel({ x: 6, y: 0 }, true); let far = 0
  for (let i = 0; i < 200; i++) { yard.step(); const { x, y } = p.body.translation(); far = Math.max(far, Math.abs(x - 21)); assert.ok(Math.abs(Math.hypot(x - p.nail.x, y - p.nail.y) - 5) < 0.1) }
  assert.ok(far > 1)
})

test('stars go by buttons, and the last moth may leave after the last button', () => {
  const round = (par, used) => { const r = new Round(level(), par); r.used = used; r.state = 'won'; return r.stars }
  assert.deepEqual([round(2, 1), round(2, 2), round(2, 3), round(2, 4)], [3, 3, 2, 1])
  const r = new Round(level(), 1); assert.equal(r.buttons.length, 1 + SPARE)
  for (let i = 0; i < 1 + SPARE; i++) { assert.ok(r.fling(75, 20)); assert.equal(r.fling(75, 20), false, 'one at a time'); r.yard.shot.body.setTranslation({ x: 80, y: 1 }, true); r.step() }
  assert.equal(r.state, 'play'); r.yard.moths[0].body.setLinvel({ x: 9, y: 0 }, true); r.step(); assert.equal(r.state, 'won'); assert.equal(r.stars, 1)
  const lost = new Round(level(), 1); for (let i = 0; i < 1 + SPARE; i++) { lost.fling(75, 20); while (lost.yard.shot) lost.step() }
  for (let t = 0; lost.state === 'play' && t < 8; t += STEP) lost.step(); assert.equal(lost.state, 'lost'); assert.equal(lost.stars, 0)
})

test('nothing ends up under the ground or nowhere at all', () => {
  for (const [angle, speed] of [[0, 29], [8, 29], [16, 27], [75, 29], [40, 21]]) {
    const yard = new Yard(level({ parts: [...house, ['tin', 24, 3.5], ['wheel', 28.5, 1], ['ruler', 20, 6, 0, 4]], moths: [[24, 0.6]] })); yard.fling(angle, speed); run(yard, 90); yard.tug(); run(yard, 300)
    for (const [i, [x, y, r]] of places(yard).entries()) assert.ok([x, y, r].every(Number.isFinite) && y > 0 && Math.abs(x) < 95, `${yard.pieces[i].kind} at ${x}, ${y}`)
  }
  assert.ok(PIECES.reel)
})
