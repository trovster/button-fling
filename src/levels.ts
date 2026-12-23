import type { Kind, Level, Part } from './sim/Pieces.ts'

/** Two reels with a ruler on top, 2.5 m high. A moth on its floor is at `y + 0.6`, and one on its roof at `y + 3.1`. */
const storey = (x: number, y = 0, pillar: Kind = 'reel'): Part[] => [[pillar, x - 1.8, y + 1], [pillar, x + 1.8, y + 1], ['ruler', x, y + 2.25]]
/** The same with matchboxes, 2 m high. */
const flat = (x: number, y = 0): Part[] => [['box', x - 1.75, y + 0.75], ['box', x + 1.75, y + 0.75], ['ruler', x, y + 1.75]]
const pile = (kind: Kind, x: number, each: number, count: number, y = 0): Part[] => Array.from({ length: count }, (_, i) => [kind, x, y + (i + 0.5) * each])
/** Rulers that stand on end. */
const fence = (...xs: number[]): Part[] => xs.map(x => ['ruler', x, 2.5, 90])
const tins = (x: number, count: number, y = 0) => pile('tin', x, 2, count, y)

/** The twenty-four levels. `sim/Pieces.ts` says what the pieces are. Run `npm run solve` after any change: it plays them, and sets their pars. */
export const LEVELS: Level[] = [
  // The Garden: rulers and reels, then cushions.
  { id: '1-1', name: 'Open House', place: 0, parts: storey(23), moths: [[23, 0.6], [23, 3.1]] },
  { id: '1-2', name: 'Next Door', place: 0, parts: [...storey(20.5), ...storey(27)], moths: [[20.5, 3.1], [27, 0.6]] },
  { id: '1-3', name: 'Upstairs, Downstairs', place: 0, parts: [...storey(24), ...storey(24, 2.5)], moths: [[24, 0.6], [24, 3.1], [24, 5.6]] },
  { id: '1-4', name: 'Soft Landing', place: 0, parts: [['cushion', 20, 0.45], ...storey(24), ['cushion', 24, 2.95], ['cushion', 28, 0.45]], moths: [[20, 1.5], [24, 4], [28, 1.5]] },
  { id: '1-5', name: 'Garden Fence', place: 0, parts: fence(19.5, 22.5, 25.5, 28.5), moths: [[21, 0.6], [24, 0.6], [27, 0.6]] },
  { id: '1-6', name: 'The Terrace', place: 0, parts: [...storey(21), ...storey(26.2), ...storey(23.6, 2.5), ['cushion', 23.6, 5.45]], moths: [[21, 0.6], [23.6, 3.1], [23.6, 6.5]] },
  // The Sewing Table: matchboxes, and tins that only a tug can beat.
  { id: '2-1', name: 'Strike a Light', place: 1, parts: [...pile('box', 22, 1.5, 2), ...pile('box', 24.1, 1.5, 3), ...pile('box', 26.2, 1.5, 2)], moths: [[22, 3.6], [24.1, 5.1], [26.2, 3.6]] },
  { id: '2-2', name: 'Matchbox Flats', place: 1, parts: [...flat(24), ...flat(24, 2), ...flat(24, 4)], moths: [[24, 0.6], [24, 2.6], [24, 4.6], [24, 6.6]] },
  { id: '2-3', name: 'Tin Hat', place: 1, parts: [...storey(24), ['tin', 24, 3.5]], moths: [[24, 0.6], [24, 5.1]] },
  { id: '2-4', name: 'Round the Back', place: 1, parts: [...tins(21, 2), ['cushion', 25.5, 0.45], ['cushion', 25.5, 1.35]], moths: [[21, 4.6], [23.2, 0.6]] },
  { id: '2-5', name: 'Fort Button', place: 1, parts: [['tin', 19.4, 1], ['box', 19.4, 2.75], ...storey(23.6), ...flat(29.2)], moths: [[19.4, 4.1], [23.6, 0.6], [23.6, 3.1], [29.2, 2.6]] },
  { id: '2-6', name: 'The Workbox', place: 1, parts: [...tins(19.5, 1), ...flat(25.2), ...storey(25.2, 2), ['tin', 29.6, 1], ['cushion', 29.6, 2.45]], moths: [[21.7, 0.6], [25.2, 2.6], [25.2, 5.1], [29.6, 3.5]], coats: [0] },
  // The Washing Line: things that hang, and swing.
  { id: '3-1', name: 'Hung Out to Dry', place: 2, parts: [['ruler', 22, 4, 0, 6], ['ruler', 28, 6, 0, 4]], moths: [[22, 4.85], [28, 6.85]] },
  { id: '3-2', name: 'Swing Set', place: 2, parts: [['ruler', 20.5, 3, 0, 7], ...storey(26), ['ruler', 26, 6, 0, 5]], moths: [[20.5, 3.85], [26, 0.6], [26, 6.85]] },
  { id: '3-3', name: 'Tin Pendulum', place: 2, parts: [['tin', 20.5, 3.2, 0, 7], ...storey(24.5), ...storey(24.5, 2.5)], moths: [[24.5, 3.1], [24.5, 5.6]] },
  { id: '3-4', name: 'Wet Cushions', place: 2, parts: [['cushion', 19.5, 3, 90, 5], ['cushion', 22.3, 5, 90, 4], ...storey(26), ['cushion', 26, 2.95]], moths: [[26, 0.6], [26, 4], [22.3, 0.6]] },
  { id: '3-5', name: 'The Mobile', place: 2, parts: [['ruler', 21, 2.5, 0, 9], ['ruler', 24.5, 5.5, 0, 6], ['ruler', 28, 8.5, 0, 3]], moths: [[21, 3.35], [24.5, 6.35], [28, 9.35]] },
  { id: '3-6', name: 'Spin Cycle', place: 2, parts: [...storey(21), ['wheel', 21, 3.5], ['ruler', 25.5, 6.5, 0, 5], ...tins(26, 1), ['box', 26, 2.75]], moths: [[21, 0.6], [25.5, 7.35], [26, 4.1], [28.4, 0.6]] },
  // The Moon: a third of the pull, so everything takes its time.
  { id: '4-1', name: 'One Small Fling', place: 3, parts: [...storey(24), ['box', 24, 3.25]], moths: [[24, 0.6], [24, 4.6]] },
  { id: '4-2', name: 'Moonbase Cotton', place: 3, parts: [...storey(20.3), ...storey(28.5), ['cushion', 24.4, 0.45]], moths: [[20.3, 3.1], [24.4, 1.5], [28.5, 3.1]] },
  { id: '4-3', name: 'Launch Tower', place: 3, parts: [0, 2.5, 5, 7.5].flatMap(y => storey(25, y)), moths: [[25, 3.1], [25, 5.6], [25, 10.6]] },
  { id: '4-4', name: 'Crater Rim', place: 3, parts: [['tin', 18.2, 1], ['tin', 29.8, 1], ...flat(24), ['cushion', 24, 2.45]], moths: [[18.2, 2.6], [24, 3.5], [27.5, 0.6]] },
  { id: '4-5', name: 'Zero Knitting', place: 3, parts: [['ruler', 19.8, 3, 0, 8], ...storey(25), ['wheel', 25, 3.5], ['ruler', 28.8, 6.2, 0, 5]], moths: [[19.8, 3.85], [25, 0.6], [28.8, 7.05]] },
  { id: '4-6', name: 'The Dark Side of the Spool', place: 3, parts: [['tin', 18.6, 1], ...storey(24.2), ...storey(24.2, 2.5), ...flat(30)], moths: [[18.6, 2.6], [24.2, 3.1], [24.2, 5.6], [30, 2.6]], coats: [1] },
]
