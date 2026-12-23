export type Kind = 'reel' | 'wheel' | 'ruler' | 'cushion' | 'box' | 'tin'
export type Button = 'small' | 'coat'
export interface Stuff { /** Half its size, or for a round thing its radius twice. */ w: number; h: number; round?: boolean; weight: number; grip: number; bounce: number }

/** What buildings are made of. Sizes are in metres, and `weight` is for each square metre. */
export const PIECES: Record<Kind, Stuff> = {
  reel: { w: 0.7, h: 1, weight: 0.7, grip: 0.7, bounce: 0.05 },
  wheel: { w: 1, h: 1, round: true, weight: 0.6, grip: 0.8, bounce: 0.1 },
  ruler: { w: 2.5, h: 0.25, weight: 0.6, grip: 0.6, bounce: 0.05 },
  cushion: { w: 1.5, h: 0.45, weight: 0.25, grip: 0.9, bounce: 0.3 },
  /** The only thing that breaks. */
  box: { w: 1, h: 0.75, weight: 0.35, grip: 0.6, bounce: 0.05 },
  tin: { w: 1.5, h: 1, weight: 3, grip: 0.8, bounce: 0.02 },
}
/** What Spool flings. A coat button is a little slower. */
export const BUTTONS: Record<Button, { r: number; weight: number; speed: number }> = { small: { r: 0.7, weight: 2.2, speed: 1 }, coat: { r: 0.95, weight: 2.6, speed: 0.92 } }

/** `[kind, x, y, degrees, metres of string]`: where its middle is, how it leans, and how far above it hangs from, if it does. */
export type Part = [kind: Kind, x: number, y: number, angle?: number, hang?: number]
export interface Level { id: string; name: string; place: number; parts: Part[]; moths: [x: number, y: number][]; /** Which buttons are coat buttons, counting from the first. */ coats?: number[] }

/**
 * Sine and cosine of an angle in degrees, up to 90. Browsers may differ in the last digit of `Math.sin`, and in a pile of falling
 * reels that is enough to change the ending. Adding and multiplying are always the same.
 */
export const sine = (degrees: number) => { const x = degrees * 0.017453292519943295, q = x * x; return x * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110))))) }
export const cosine = (degrees: number) => sine(90 - degrees)
/** The same goes for `Math.hypot`, but not for a square root. */
export const long = (x: number, y: number) => Math.sqrt(x * x + y * y)
