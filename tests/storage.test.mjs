import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ readStars, saveStars, readMuted, saveMuted }] } = await modules(['Storage'])
after(() => server.close())
const store = new Map()
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }

test('the stars and the sound setting are kept', () => { const stars = { '1-1': 3, '4-6': 1 }; saveStars(stars); saveMuted(true); assert.deepEqual(readStars(), stars); assert.equal(readMuted(), true) })
test('bad saved data starts fresh, one level at a time', () => {
  for (const bad of ['', 'stars', 'null', '4', '[]', '[3]', '{"1-1":null}', '{"1-1":"3"}', '{"1-1":4}', '{"1-1":1.5}', '{"9-9":3}', '{"1-7":3}']) { store.set('button-fling:stars', bad); assert.deepEqual(readStars(), {}, bad) }
  store.set('button-fling:stars', '{"1-1":2,"1-2":-7,"__proto__":3}'); assert.deepEqual(readStars(), { '1-1': 2 })
})
test('storage that is switched off is not an error', () => { globalThis.localStorage = { getItem() { throw new Error('off') }, setItem() { throw new Error('off') } }; saveStars({}); assert.deepEqual(readStars(), {}) })
