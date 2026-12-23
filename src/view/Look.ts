import type { Kind } from './Fabric.ts'
import type { PropName } from './Props.ts'

/** One sheet of fabric that runs across the picture, in front or behind. */
export interface Layer {
  /** Its front edge. 0 is where the buildings are, and more is nearer the camera. */
  z: number
  /** The height of its top edge, and the waves in it: metres high, metres long, and where they start. */
  y: number
  waves: [height: number, length: number, start: number][]
  fabric: Kind
  color: string
  /** Metres for one repeat of the texture. */
  scale: number
  stitch?: string
  /** Drawn in the soft-focus pass behind everything. */
  far?: boolean
  props?: { names: PropName[]; /** Metres between them, roughly. */ every: number; size?: number; back?: number; lift?: number }
}
export interface Look {
  name: string
  sky: { low: string; high: string }
  light: { key: string; power: number; above: string; below: string; fill: number }
  /** What the ground is made of, and what's sewn along the front of it. */
  land: { fabric: Kind; color: string; scale: number; trim: Kind; top: string; thread: string; hem: 'scallop' | 'zigzag' | 'drip' | 'fringe' }
  layers: Layer[]
  /** What hangs in the air on a thread: what, where, and how big. */
  hangs: [name: PropName, x: number, y: number, z: number, size: number][]
  /** What a cotton reel is wound with here. */
  threads: string[]
}

export const LOOKS: Look[] = [
  {
    name: 'The Garden', sky: { low: '#e9efc6', high: '#54adba' }, light: { key: '#ffe7c0', power: 3.3, above: '#b4dbe4', below: '#6a6a3a', fill: 1.1 },
    land: { fabric: 'felt', color: '#b8753f', scale: 5, trim: 'felt', top: '#86bd3f', thread: '#fdf6d8', hem: 'scallop' },
    layers: [
      { z: 3.6, y: -3.2, waves: [[0.6, 23, 1], [0.3, 9, 0]], fabric: 'felt', color: '#5f9a3a', scale: 8, stitch: '#dcebaa' },
      { z: 4.8, y: -7, waves: [[0.7, 19, 2], [0.2, 7, 1]], fabric: 'felt', color: '#3f7d54', scale: 8, stitch: '#a9d3a2' },
      { z: 6, y: -11.5, waves: [[0.8, 26, 0]], fabric: 'cord', color: '#33798f', scale: 10 },
      { z: -9, y: 1.4, waves: [[1.4, 46, 0.6], [0.6, 19, 2]], fabric: 'felt', color: '#dcae3f', scale: 11, stitch: '#fff3cd', props: { names: ['tree_fir', 'tree_pom', 'bush', 'tree_pom', 'toadstool'], every: 8, size: 1, back: 2 } },
      { z: -26, y: 4.4, waves: [[2.8, 71, 2], [1.1, 30, 0]], fabric: 'felt', color: '#6ba359', scale: 15, stitch: '#dcebb4', far: true, props: { names: ['tree_fir', 'tree_pom'], every: 13, size: 1.6, back: 3 } },
      { z: -50, y: 9, waves: [[4, 118, 4], [1.6, 52, 1]], fabric: 'cord', color: '#4b9aa8', scale: 24, far: true },
    ],
    hangs: [['cloud', 6, 15, -9, 0.9], ['cloud', 31, 17.5, -11, 1.1], ['cloud', 18, 25, -8, 0.8], ['cloud', 2, 33, -10, 1.1], ['cloud', 29, 38, -9, 0.9], ['cloud', -16, 20, -10, 1], ['cloud', 48, 24, -10, 1]],
    threads: ['#e8563f', '#ffc531', '#f0397a', '#35a89c'],
  },
  {
    name: 'The Sewing Table', sky: { low: '#e3a066', high: '#5d3a5c' }, light: { key: '#ffd3a0', power: 3.6, above: '#b8a4d0', below: '#8a5236', fill: 1.35 },
    land: { fabric: 'wood', color: '#b87840', scale: 6, trim: 'hessian', top: '#e8cd97', thread: '#2f8f86', hem: 'fringe' },
    layers: [
      { z: 3.6, y: -3.4, waves: [[0.5, 29, 1]], fabric: 'hessian', color: '#8f5a7a', scale: 5, stitch: '#f0c9d8' },
      { z: 4.8, y: -7.2, waves: [[0.5, 21, 0]], fabric: 'felt', color: '#5a3a66', scale: 8 },
      { z: 6, y: -11.5, waves: [[0.5, 24, 2]], fabric: 'felt', color: '#38264a', scale: 9 },
      { z: -9, y: 0.4, waves: [[0.4, 61, 1]], fabric: 'wood', color: '#96592f', scale: 9, props: { names: ['scissors', 'pincushion', 'thimble', 'pincushion'], every: 9, size: 1, back: 3 } },
      { z: -26, y: 2.4, waves: [[0.8, 90, 2]], fabric: 'hessian', color: '#8a5a4a', scale: 12, far: true, props: { names: ['lamp', 'reel', 'tin', 'reel'], every: 21, size: 1.8, back: 3 } },
      { z: -50, y: 5, waves: [[1.4, 120, 4]], fabric: 'felt', color: '#6b4460', scale: 24, far: true },
    ],
    hangs: [], threads: ['#2f8f86', '#f0397a', '#ffc531', '#7a4fa0'],
  },
  {
    name: 'The Washing Line', sky: { low: '#ffcf8a', high: '#c9567a' }, light: { key: '#ffc98e', power: 3.7, above: '#e8a0b8', below: '#7a4a5a', fill: 1.15 },
    land: { fabric: 'knit', color: '#7a4a78', scale: 3.6, trim: 'felt', top: '#c7a13f', thread: '#fff0cf', hem: 'zigzag' },
    layers: [
      { z: 3.6, y: -3.2, waves: [[0.6, 25, 1], [0.3, 10, 0]], fabric: 'felt', color: '#8c5a86', scale: 8, stitch: '#f6cfd6' },
      { z: 4.8, y: -7, waves: [[0.7, 21, 3]], fabric: 'knit', color: '#5f3f74', scale: 6 },
      { z: 6, y: -11.5, waves: [[0.8, 27, 2]], fabric: 'felt', color: '#3f2c5a', scale: 9 },
      { z: -9, y: 0.8, waves: [[1.1, 53, 0], [0.5, 21, 2]], fabric: 'felt', color: '#d98a4a', scale: 10, stitch: '#ffe9c4', props: { names: ['washing', 'bush', 'washing', 'tree_pom'], every: 13, size: 1, back: 3 } },
      { z: -26, y: 4, waves: [[2.6, 76, 2], [1.1, 33, 1]], fabric: 'felt', color: '#c2607a', scale: 14, stitch: '#ffc9b4', far: true, props: { names: ['tree_fir', 'tree_pom'], every: 15, size: 1.6, back: 3 } },
      { z: -50, y: 8.5, waves: [[4, 121, 4], [1.5, 49, 0]], fabric: 'cord', color: '#9a4a7e', scale: 24, far: true },
    ],
    hangs: [['cloud', 9, 18, -11, 1], ['cloud', 32, 21, -11, 0.8], ['cloud', 20, 30, -9, 1.1], ['cloud', 3, 38, -9, 0.9], ['cloud', -17, 22, -11, 1], ['cloud', 49, 26, -11, 1]],
    threads: ['#ffc531', '#35a89c', '#fff3dc', '#e8563f'],
  },
  {
    name: 'The Moon', sky: { low: '#3d3f7c', high: '#14173a' }, light: { key: '#fff2d8', power: 3.4, above: '#8d92e0', below: '#4a4668', fill: 1.2 },
    land: { fabric: 'felt', color: '#7d7896', scale: 5, trim: 'felt', top: '#d6d2e4', thread: '#6d66a8', hem: 'drip' },
    layers: [
      { z: 3.6, y: -3.2, waves: [[0.6, 24, 1], [0.3, 11, 0]], fabric: 'felt', color: '#a39ebb', scale: 8, stitch: '#e8e4f6' },
      { z: 4.8, y: -7, waves: [[0.7, 20, 2]], fabric: 'felt', color: '#6f6a90', scale: 8 },
      { z: 6, y: -11.5, waves: [[0.8, 25, 1]], fabric: 'felt', color: '#454168', scale: 9 },
      { z: -9, y: 0.9, waves: [[1.3, 47, 0.6], [0.5, 18, 2]], fabric: 'felt', color: '#b3aec9', scale: 11, stitch: '#efecfa', props: { names: ['rock', 'crater', 'rock', 'thimble', 'crater'], every: 8, size: 1.1, back: 2 } },
      { z: -26, y: 3.6, waves: [[2.6, 66, 2], [1.2, 28, 0]], fabric: 'felt', color: '#7a76a3', scale: 14, far: true, props: { names: ['rock', 'crater'], every: 11, size: 2, back: 3 } },
      { z: -50, y: 7, waves: [[3.6, 110, 4]], fabric: 'felt', color: '#4f4d86', scale: 24, far: true },
    ],
    hangs: [['earth', 12, 14.5, -12, 1.1], ['star', 3, 12, -8, 0.6], ['star', 21.5, 19, -9, 0.5], ['star', 31, 14.5, -10, 0.75], ['star', 25, 27, -8, 0.7], ['star', 6, 25, -9, 0.6], ['star', 16, 34, -8, 0.8], ['star', 30, 39, -9, 0.6], ['star', 1, 43, -8, 0.7], ['star', 9, 19.5, -9, 0.45], ['star', 17.5, 13.2, -10, 0.4], ['star', 26.5, 16.8, -9, 0.4], ['star', -14, 18, -9, 0.8], ['star', 46, 20, -9, 0.7]],
    threads: ['#6f8cf0', '#ff7ab0', '#ffd34d', '#7fd6c8'],
  },
]
