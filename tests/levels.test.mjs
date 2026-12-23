import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { LEVELS, PLACES, Round, SPARE, Yard, server } from './yard.mjs'
const plays = JSON.parse(readFileSync(new URL('../src/solutions.json', import.meta.url), 'utf8'))
after(() => server.close())

test('there are six levels in each of the four places, in order', () => {
  assert.deepEqual(LEVELS.map(l => l.id), PLACES.flatMap((_, p) => [1, 2, 3, 4, 5, 6].map(n => `${p + 1}-${n}`)))
  assert.ok(LEVELS.every(l => l.place === +l.id[0] - 1 && l.moths.length && l.moths.length < 5)); assert.equal(new Set(LEVELS.map(l => l.name)).size, 24)
})
for (const level of LEVELS) test(`${level.id} ${level.name} stands by itself, and is won in par the same way every time`, () => {
  const yard = new Yard(level); assert.equal(yard.left, level.moths.length)
  for (let i = 0; i < 600; i++) yard.step()
  assert.equal(yard.left, level.moths.length, 'no moth leaves by itself'); assert.ok(yard.calm)
  yard.pieces.forEach((p, i) => { const { x, y } = p.body.translation(), [kind, px, py] = level.parts[i]; assert.ok(!p.gone && Math.hypot(x - px, y - py) < 0.2, `${kind} ${i} moved`) }); yard.free()

  const par = plays[level.id].length, ends = [0, 1].map(() => { const r = new Round(level, par); assert.ok(r.replay(plays[level.id])); assert.equal(r.stars, 3); assert.equal(r.used, par); const at = r.yard.pieces.filter(p => !p.gone).map(p => p.body.translation()); r.free(); return JSON.stringify(at) })
  assert.equal(ends[0], ends[1])
  // A shot that hardly tries does nothing, however often.
  const weak = new Round(level, par); assert.ok(!weak.replay(Array.from({ length: par + SPARE }, () => [75, 20, 1]))); weak.free()
})
