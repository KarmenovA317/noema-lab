/**
 * High-frequency mutable runtime state shared between DOM, WebGL and HUD.
 * Deliberately NOT reactive: written every frame, read inside rAF / useFrame loops.
 */
export const runtime = {
  /** normalized pointer, -1..1 */
  pointer: { x: 0, y: 0 },
  /** raw pointer in px */
  pointerPx: { x: 0, y: 0 },
  /** device tilt from gyroscope, -1..1 */
  gyro: { x: 0, y: 0, active: false },
  /** lenis scroll velocity (px/frame) */
  scrollVelocity: 0,
  /** overall page progress 0..1 */
  scrollProgress: 0,
  /** hero scroll progress 0..1 */
  heroProgress: 0,
  /** measured FPS */
  fps: 60,
  /** per-canvas render stats, summed by HUD */
  gl: {} as Record<string, { calls: number; triangles: number; points: number; lines: number; geometries: number; textures: number }>,
  /** pulse: DOM sets the request flag, the render loop stamps it with its own clock */
  heroPulseRequest: false,
  heroPulseAt: -10,
}

export type RuntimeGL = (typeof runtime.gl)[string]
