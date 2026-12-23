const NS = 'button-fling:'
const read = (key: string) => { try { return localStorage.getItem(NS + key) } catch { return null } }
const write = (key: string, value: string) => { try { localStorage.setItem(NS + key, value) } catch { /* Storage may be full or switched off. */ } }

/** The most stars so far for each level that has been cleared. */
export type Stars = Partial<Record<string, number>>

/** Anything that doesn't make sense is left out. */
export function readStars(): Stars {
  let saved: unknown
  try { saved = JSON.parse(read('stars') ?? '') } catch { return {} }
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {}
  return Object.fromEntries(Object.entries(saved).filter(([id, n]) => /^[1-4]-[1-6]$/.test(id) && [1, 2, 3].includes(n)))
}
export const saveStars = (stars: Stars) => write('stars', JSON.stringify(stars))
export const readMuted = () => read('muted') === '1'
export const saveMuted = (muted: boolean) => write('muted', muted ? '1' : '0')
