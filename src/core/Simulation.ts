/** Shared simulation contract. No DOM, frame scheduling or renderer dependencies. */
export const HZ = 120
export const STEP = 1 / HZ
export type Surface = 'stone' | 'moving' | 'boost' | 'crumble' | 'checkpoint' | 'finish'
export interface Controls {
  forward: number
  right: number
  jump: boolean
  dash: boolean
  flip: boolean
}
export const NEUTRAL: Readonly<Controls> = Object.freeze({ forward: 0, right: 0, jump: false, dash: false, flip: false })
