/** Flags as shapes on a sheet of 30 x 20. The first one is the player's. */
export const FLAGS: { d: string; fill: string }[][] = [
  [
    { d: 'M0 0h30v20H0z', fill: '#1f7f86' },
    { d: 'M0 11h30v9H0z', fill: '#fff8e8' },
    { d: 'M10 11a5 5 0 0 1 10 0z', fill: '#f0b32e' },
  ],
  // Sangistan: a mountain and a hard star.
  [
    { d: 'M0 0h30v20H0z', fill: '#a8322a' },
    { d: 'M3 20L12 7l5 7 3.5-4.5L28 20z', fill: '#2b2523' },
    { d: 'M15 1.5l1.2 2.6 2.8.3-2.1 1.9.6 2.8-2.5-1.4-2.5 1.4.6-2.8L11 4.4l2.8-.3z', fill: '#f3e3c0' },
  ],
  // Gulzameen: a golden flower.
  [
    { d: 'M0 0h30v20H0z', fill: '#6d4792' },
    { d: 'M0 0h30v3H0zM0 17h30v3H0z', fill: '#e8c25a' },
    { d: 'M15 4.6a2.6 2.6 0 0 1 2.4 3.6 2.6 2.6 0 0 1 2.7 4 2.6 2.6 0 0 1-3.8 1.5 1.6 1.6 0 0 1-2.6 0 2.6 2.6 0 0 1-3.8-1.5 2.6 2.6 0 0 1 2.7-4A2.6 2.6 0 0 1 15 4.6z', fill: '#f4d98a' },
    { d: 'M15 8.4a1.9 1.9 0 1 0 .01 0z', fill: '#6d4792' },
  ],
  // Sabzwadi: a green leaf over the river.
  [
    { d: 'M0 0h30v20H0z', fill: '#f7f4e6' },
    { d: 'M0 15h30v5H0z', fill: '#3c7fb5' },
    { d: 'M15 2c5.6 3.4 5.6 8 0 12-5.6-4-5.6-8.6 0-12z', fill: '#3f8a4a' },
    { d: 'M14.6 5h.8v11h-.8z', fill: '#f7f4e6' },
  ],
  // Zarkhez: two faces of one coin.
  [
    { d: 'M0 0h30v20H0z', fill: '#1f7a5c' },
    { d: 'M30 0v20H0z', fill: '#12463a' },
    { d: 'M15 5a5 5 0 0 0 0 10z', fill: '#f0cf6a' },
    { d: 'M15 5a5 5 0 0 1 0 10z', fill: '#c98f2b' },
  ],
  // The world council.
  [
    { d: 'M0 0h30v20H0z', fill: '#e9f1f4' },
    { d: 'M15 4a6 6 0 1 0 .01 0zm0 1.6a4.4 4.4 0 1 1-.01 0z', fill: '#4c7f98' },
    { d: 'M9 9.3h12v1.4H9z', fill: '#4c7f98' },
  ],
]
export const COUNCIL = 5

let paths: { path: Path2D; fill: string }[][] | null = null
/** A flag on a pole that stands on (0, 0). The pole is 1 high. */
export function drawFlagOf(g: CanvasRenderingContext2D, country: number) {
  paths ??= FLAGS.map((f) => f.map((p) => ({ path: new Path2D(p.d), fill: p.fill })))
  g.save()
  g.save()
  g.translate(0, -1)
  g.scale(0.027, 0.027)
  for (const p of paths[country]) {
    g.fillStyle = p.fill
    g.fill(p.path)
  }
  g.lineWidth = 1.8
  g.strokeStyle = '#2a3a43'
  g.strokeRect(0, 0, 30, 20)
  g.restore()
  g.beginPath()
  g.moveTo(0, -1.08)
  g.lineTo(0, 0)
  g.lineWidth = 0.075
  g.lineCap = 'round'
  g.strokeStyle = '#2a3a43'
  g.stroke()
  g.restore()
}
