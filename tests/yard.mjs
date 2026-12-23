import { modules } from './harness.mjs'
export const { server, result: [{ Yard, YARD, STEP, ready, tidy, PLACES }, { Round, SPARE }, { LEVELS }, { PIECES, BUTTONS, sine, cosine }] } = await modules(['sim/Yard', 'sim/Round', 'levels', 'sim/Pieces'])
await ready()
