import { useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { runtime } from '../lib/runtime'

/**
 * Collects renderer stats for the X-Ray HUD. autoReset is disabled so all passes
 * of the post-processing chain are counted; we reset manually at frame start.
 */
export function StatsProbe({ id }: { id: string }) {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    gl.info.autoReset = false
    return () => {
      delete runtime.gl[id]
    }
  }, [gl, id])
  useFrame(() => {
    const r = gl.info.render
    const m = gl.info.memory
    runtime.gl[id] = {
      calls: r.calls,
      triangles: r.triangles,
      points: r.points,
      lines: r.lines,
      geometries: m.geometries,
      textures: m.textures,
    }
    gl.info.reset()
  }, -1000)
  return null
}
