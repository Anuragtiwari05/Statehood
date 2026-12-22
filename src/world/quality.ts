export type Quality = 'low' | 'medium' | 'high'

export const QUALITY = {
  low: { pixels: 1.1, shadow: 1024, near: 90, middle: 260, treeNear: 28, treeMiddle: 80, trees: 1800, texture: 512, effects: false },
  medium: { pixels: 1.5, shadow: 2048, near: 190, middle: 520, treeNear: 60, treeMiddle: 170, trees: 3600, texture: 1024, effects: false },
  high: { pixels: 2, shadow: 4096, near: 320, middle: 900, treeNear: 110, treeMiddle: 300, trees: 6000, texture: 1024, effects: true },
} satisfies Record<Quality, object>

export type Settings = (typeof QUALITY)[Quality]

const KEY = 'statehood-graphics'

/** Phones start on Low. The player's own choice is remembered. */
export function firstQuality(): Quality {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved && saved in QUALITY) return saved as Quality
  } catch {
    // No storage in this browser.
  }
  return matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600 ? 'low' : 'medium'
}

export function rememberQuality(quality: Quality) {
  try {
    localStorage.setItem(KEY, quality)
  } catch {
    // It works for this visit only.
  }
}
