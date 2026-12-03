import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Grid, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { MATERIALS, layout, useConfig, type MaterialId, type Part, type PartKind } from './model'
import { useApp, PALETTES } from '../../store/app'
import { runtime } from '../../lib/runtime'
import { damp, isMobileViewport } from '../../lib/utils'
import { StatsProbe } from '../../three/StatsProbe'
import { configInput } from './configInput'


function woodTexture(c1: string, c2: string, seed: number) {
  const cv = document.createElement('canvas')
  cv.width = 512
  cv.height = 512
  const g = cv.getContext('2d')!
  g.fillStyle = c1
  g.fillRect(0, 0, 512, 512)
  let s = seed
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 170; i++) {
    const y = rnd() * 512
    const amp = 2 + rnd() * 9
    const freq = 0.006 + rnd() * 0.02
    g.strokeStyle = c2
    g.globalAlpha = 0.05 + rnd() * 0.16
    g.lineWidth = 0.6 + rnd() * 2.4
    g.beginPath()
    for (let x = 0; x <= 512; x += 8) {
      const yy = y + Math.sin(x * freq + i) * amp + Math.sin(x * 0.05 + i * 3) * 0.8
      if (x === 0) g.moveTo(x, yy)
      else g.lineTo(x, yy)
    }
    g.stroke()
  }
  g.globalAlpha = 1
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 4
  return tex
}

function useMaterials() {
  return useMemo(() => {
    const body: Record<MaterialId, THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial> = {} as never
    ;(Object.keys(MATERIALS) as MaterialId[]).forEach((id, i) => {
      const m = MATERIALS[id]
      if (m.transparent) {
        body[id] = new THREE.MeshPhysicalMaterial({ color: m.color, roughness: m.rough, metalness: 0, transparent: true, opacity: 0.62, clearcoat: 0.6, depthWrite: false })
      } else {
        body[id] = new THREE.MeshStandardMaterial({
          color: m.grain ? '#ffffff' : m.color,
          map: m.grain ? woodTexture(m.color, m.color2, 1234 + i * 77) : null,
          roughness: m.rough,
          metalness: m.metal,
          envMapIntensity: m.metal > 0.5 ? 1.2 : 0.7,
        })
      }
    })
    return {
      body,
      back: new THREE.MeshStandardMaterial({ color: '#1d1d22', roughness: 0.85 }),
      door: new THREE.MeshPhysicalMaterial({ color: '#dfe9ef', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.2, clearcoat: 1, depthWrite: false }),
      leg: new THREE.MeshStandardMaterial({ color: '#1a1a1d', roughness: 0.35, metalness: 0.9 }),
      led: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
    }
  }, [])
}

const CAP: Record<PartKind, number> = { body: 16, shelf: 40, back: 1, door: 8, leg: 16, led: 48 }

function Model() {
  const cfg = useConfig((s) => s.cfg)
  const explode = useConfig((s) => s.explode)
  const wire = useConfig((s) => s.wire)
  const xray = useApp((s) => s.xray)
  const mats = useMaterials()
  const box = useMemo(() => new THREE.BoxGeometry(1, 1, 1), [])
  const cyl = useMemo(() => new THREE.CylinderGeometry(0.5, 0.42, 1, 18), [])
  const refs = useRef<Partial<Record<PartKind, THREE.InstancedMesh | null>>>({})
  const cur = useRef({ width: cfg.width, height: cfg.height, depth: cfg.depth, t: MATERIALS[cfg.material].t, e: 0 })
  const m4 = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const pv = useMemo(() => new THREE.Vector3(), [])
  const sv = useMemo(() => new THREE.Vector3(), [])
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const lv = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => {
    const all = [...Object.values(mats.body), mats.back, mats.door, mats.leg]
    all.forEach((m) => (m.wireframe = wire || xray))
  }, [wire, xray, mats])

  useEffect(() => () => {
    box.dispose()
    cyl.dispose()
    Object.values(mats.body).forEach((m) => {
      m.map?.dispose()
      m.dispose()
    })
    ;[mats.back, mats.door, mats.leg, mats.led].forEach((m) => m.dispose())
  }, [box, cyl, mats])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20)
    const c = cur.current
    const tgtT = MATERIALS[cfg.material].t
    c.width = damp(c.width, cfg.width, 9, dt)
    c.height = damp(c.height, cfg.height, 9, dt)
    c.depth = damp(c.depth, cfg.depth, 9, dt)
    c.t = damp(c.t, tgtT, 9, dt)
    c.e = damp(c.e, explode ? 1 : 0, 5, dt)
    const parts = layout({ width: c.width, height: c.height, depth: c.depth, sections: cfg.sections, shelves: cfg.shelves, t: c.t, options: cfg.options }, c.e)
    const buckets: Record<PartKind, Part[]> = { body: [], shelf: [], back: [], door: [], leg: [], led: [] }
    parts.forEach((p) => buckets[p.kind].push(p))
    ;(Object.keys(buckets) as PartKind[]).forEach((k) => {
      const mesh = refs.current[k]
      if (!mesh) return
      const list = buckets[k]
      list.forEach((p, i) => {
        pv.set(p.x / 1000, p.y / 1000, p.z / 1000)
        sv.set(Math.max(p.w, 0.1) / 1000, Math.max(p.h, 0.1) / 1000, Math.max(p.d, 0.1) / 1000)
        m4.compose(pv, q, sv)
        mesh.setMatrixAt(i, m4)
      })
      mesh.count = list.length
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    })
    const accent = PALETTES[useApp.getState().palette].accent
    mats.led.color.set(accent).multiplyScalar(1.4)
    const W = c.width / 1000
    const H = c.height / 1000
    const D = c.depth / 1000
    const place = (el: HTMLElement | null, x: number, y: number, z: number, text: string) => {
      if (!el) return
      lv.set(x, y, z).project(camera)
      const px = (lv.x * 0.5 + 0.5) * size.width
      const py = (-lv.y * 0.5 + 0.5) * size.height
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`
      el.style.opacity = lv.z < 1 ? '1' : '0'
      if (el.textContent !== text) el.textContent = text
    }
    const L = configInput.labels
    place(L.w, 0, H + 0.1 + c.e * 0.26, D / 2, `W ${Math.round(c.width)}`)
    place(L.h, W / 2 + 0.14 + c.e * 0.26, H / 2, D / 2, `H ${Math.round(c.height)}`)
    place(L.d, W / 2 + 0.06 + c.e * 0.26, 0.03, 0, `D ${Math.round(c.depth)}`)
  })

  const kinds: Array<[PartKind, THREE.BufferGeometry, THREE.Material]> = [
    ['body', box, mats.body[cfg.material]],
    ['shelf', box, mats.body[cfg.material]],
    ['back', box, mats.back],
    ['leg', cyl, mats.leg],
    ['led', box, mats.led],
    ['door', box, mats.door],
  ]

  return (
    <group>
      {kinds.map(([k, g, m]) => (
        <instancedMesh
          key={k}
          ref={(el) => void (refs.current[k] = el)}
          args={[g, undefined, CAP[k]]}
          material={m}
          frustumCulled={false}
          renderOrder={k === 'door' ? 2 : 0}
        />
      ))}
    </group>
  )
}

function CameraRig() {
  const camera = useThree((s) => s.camera)
  const resetToken = useConfig((s) => s.resetToken)
  const st = useRef({ dist: 4, cy: 1, idle: 0 })
  useEffect(() => {
    configInput.angle = 0
    configInput.vel = 0
    configInput.tilt = 0
  }, [resetToken])
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20)
    const cfg = useConfig.getState().cfg
    const W = cfg.width / 1000
    const H = cfg.height / 1000
    const size = Math.max(W, H * 1.05, 1.2)
    const s = st.current
    s.dist = damp(s.dist, size * 1.75 + 0.9, 4, dt)
    s.cy = damp(s.cy, H * 0.5, 4, dt)
    if (!configInput.dragging) {
      configInput.angle += configInput.vel
      configInput.vel *= 0.93
      s.idle += dt
      if (s.idle > 3) configInput.angle += dt * 0.08
    } else s.idle = 0
    const a = -0.55 + configInput.angle + runtime.pointer.x * 0.04
    const tilt = 0.32 + configInput.tilt
    camera.position.set(Math.sin(a) * s.dist * Math.cos(tilt), s.cy + Math.sin(tilt) * s.dist, Math.cos(a) * s.dist * Math.cos(tilt))
    camera.lookAt(0, s.cy, 0)
  })
  return null
}

export default function ConfigScene({ active }: { active: boolean }) {
  const [mobile] = useState(isMobileViewport)
  const palette = useApp((s) => s.palette)
  return (
    <Canvas
      dpr={[1, mobile ? 1.5 : 2]}
      frameloop={active ? 'always' : 'never'}
      camera={{ position: [2.5, 1.6, 3.4], fov: 32, near: 0.05, far: 50 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      style={{ touchAction: 'pan-y' }}
    >
      <color attach="background" args={['#09090c']} />
      <fog attach="fog" args={['#09090c', 6, 14]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[3, 5, 2.5]} intensity={1.5} />
      <directionalLight position={[-3, 2, -2]} intensity={0.4} color={PALETTES[palette].accent2} />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={3} position={[0, 4, 2]} scale={[6, 1.2, 1]} />
        <Lightformer form="rect" intensity={1.6} position={[-4, 1.5, 0]} rotation-y={Math.PI / 2} scale={[4, 2, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[4, 1, -1]} rotation-y={-Math.PI / 2} scale={[4, 2, 1]} color={PALETTES[palette].accent} />
      </Environment>
      <Model />
      <Grid
        position={[0, -0.001, 0]}
        args={[10, 10]}
        cellSize={0.1}
        cellThickness={0.6}
        cellColor="#1d1d24"
        sectionSize={0.5}
        sectionThickness={1}
        sectionColor={PALETTES[palette].accent}
        fadeDistance={9}
        fadeStrength={1.4}
        infiniteGrid
      />
      <ContactShadows position={[0, 0, 0]} opacity={0.6} scale={7} blur={2.2} far={2.6} resolution={mobile ? 256 : 512} />
      <CameraRig />
      <StatsProbe id="configurator" />
    </Canvas>
  )
}
