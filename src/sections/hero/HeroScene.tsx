import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { Bloom, ChromaticAberration, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode, type ChromaticAberrationEffect } from 'postprocessing'
import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { PALETTES, useApp, type HeroMode } from '../../store/app'
import { useLoader } from '../../store/loader'
import { runtime } from '../../lib/runtime'
import { damp, isMobileViewport } from '../../lib/utils'
import { StatsProbe } from '../../three/StatsProbe'
import {
  CHROME_FRAG,
  DISPLACE_VERT,
  DUST_FRAG,
  DUST_VERT,
  GLASS_FRAG,
  GLASS_VERT,
  STORM_FRAG,
  STORM_VERT,
  WIRE_FRAG,
} from '../../three/glsl'

import { heroInput } from './heroInput'

const MODES: HeroMode[] = ['chrome', 'wire', 'glass', 'storm']
const warm = { compiled: false, frames: 0 }

type Uniforms = Record<string, THREE.IUniform>

function useSharedUniforms() {
  return useMemo<Uniforms>(() => {
    const p = PALETTES[useApp.getState().palette]
    return {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(p.gl[0]) },
      uColB: { value: new THREE.Color(p.gl[1]) },
      uColC: { value: new THREE.Color(p.gl[2]) },
      uPulse: { value: 0 },
      uPulseT: { value: 10 },
      uPulseDir: { value: new THREE.Vector3(0, 0, 1) },
      uMouseDir: { value: new THREE.Vector3(0, 0, 1) },
      uMouseForce: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uScroll: { value: 0 },
      uStorm: { value: 0 },
      uPixelRatio: { value: 1 },
    }
  }, [])
}

/* ------------------------------------------------------------------ modes */

function LiquidChrome({ U, detail }: { U: Uniforms; detail: number }) {
  const xray = useApp((s) => s.xray)
  const geo = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(1.25, detail)
    g.deleteAttribute('normal')
    g.deleteAttribute('uv')
    return mergeVertices(g)
  }, [detail])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: DISPLACE_VERT,
        fragmentShader: CHROME_FRAG,
        uniforms: { ...U, uAmp: { value: 0.2 }, uFreq: { value: 0.85 } },
      }),
    [U],
  )
  useEffect(() => {
    mat.wireframe = xray
  }, [xray, mat])
  useEffect(() => () => {
    geo.dispose()
    mat.dispose()
  }, [geo, mat])
  return <mesh geometry={geo} material={mat} />
}

function QuantumWire({ U, detail }: { U: Uniforms; detail: number }) {
  const geo = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(1.3, detail)
    g.deleteAttribute('normal')
    g.deleteAttribute('uv')
    return mergeVertices(g)
  }, [detail])
  const lineMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: DISPLACE_VERT,
        fragmentShader: WIRE_FRAG,
        uniforms: { ...U, uAmp: { value: 0.3 }, uFreq: { value: 0.9 }, uOpacity: { value: 0.9 } },
        wireframe: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [U],
  )
  const pointMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: DISPLACE_VERT,
        fragmentShader: WIRE_FRAG,
        defines: { POINTS: '' },
        uniforms: { ...U, uAmp: { value: 0.3 }, uFreq: { value: 0.9 }, uOpacity: { value: 1 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [U],
  )
  const rings = useRef<THREE.Group>(null)
  const ringMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
    [],
  )
  useFrame((_, dt) => {
    if (!rings.current?.parent?.visible) return
    rings.current.children.forEach((r, i) => {
      r.rotation.x += dt * (0.2 + i * 0.13)
      r.rotation.y += dt * (0.11 + i * 0.07)
    })
    ringMat.color.copy(U.uColA.value as THREE.Color).multiplyScalar(1.6)
  })
  useEffect(() => () => {
    geo.dispose()
    lineMat.dispose()
    pointMat.dispose()
    ringMat.dispose()
  }, [geo, lineMat, pointMat, ringMat])
  return (
    <group>
      <mesh geometry={geo} material={lineMat} />
      <points geometry={geo} material={pointMat} />
      <group ref={rings}>
        {[1.75, 1.95, 2.2].map((r, i) => (
          <mesh key={i} material={ringMat} rotation={[Math.PI / 2 + i * 0.6, i * 0.9, 0]}>
            <torusGeometry args={[r, 0.0035, 6, 160]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

function RefractionGlass({ U }: { U: Uniforms }) {
  const xray = useApp((s) => s.xray)
  const core = useRef<THREE.Mesh>(null)
  const shards = useRef<THREE.Group>(null)
  const geo = useMemo(() => new THREE.IcosahedronGeometry(1.22, 1), [])
  const shardGeo = useMemo(() => new THREE.OctahedronGeometry(0.16, 0), [])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GLASS_VERT,
        fragmentShader: GLASS_FRAG,
        uniforms: U,
        transparent: true,
        side: THREE.FrontSide,
      }),
    [U],
  )
  const coreMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffffff' }), [])
  useEffect(() => {
    mat.wireframe = xray
  }, [xray, mat])
  useFrame((state) => {
    if (!core.current?.parent?.visible) return
    const t = state.clock.elapsedTime
    core.current.scale.setScalar(0.38 + Math.sin(t * 2.2) * 0.035)
    coreMat.color.copy(U.uColA.value as THREE.Color).multiplyScalar(3.2)
    shards.current?.children.forEach((s, i) => {
      const a = t * (0.25 + i * 0.04) + (i / 6) * Math.PI * 2
      const r = 1.85 + Math.sin(t * 0.7 + i) * 0.15
      s.position.set(Math.cos(a) * r, Math.sin(a * 1.3 + i) * 0.55, Math.sin(a) * r)
      s.rotation.set(t * 0.8 + i, t * 0.6, 0)
    })
  })
  useEffect(() => () => {
    geo.dispose()
    shardGeo.dispose()
    mat.dispose()
    coreMat.dispose()
  }, [geo, shardGeo, mat, coreMat])
  return (
    <group>
      <mesh ref={core} material={coreMat}>
        <icosahedronGeometry args={[1, 3]} />
      </mesh>
      <mesh geometry={geo} material={mat} renderOrder={2} />
      <group ref={shards}>
        {Array.from({ length: 6 }).map((_, i) => (
          <mesh key={i} geometry={shardGeo} material={mat} renderOrder={3} />
        ))}
      </group>
    </group>
  )
}

function ParticleStorm({ U, count }: { U: Uniforms; count: number }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const rnd = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      // shell distribution with a dense core
      const u = Math.random()
      const v = Math.random()
      const th = u * Math.PI * 2
      const ph = Math.acos(2 * v - 1)
      const r = 1.05 + Math.pow(Math.random(), 2.2) * 0.8 * (Math.random() > 0.85 ? 1.6 : 1)
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th)
      pos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th)
      pos[i * 3 + 2] = r * Math.cos(ph)
      rnd[i] = Math.random()
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1))
    return g
  }, [count])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: STORM_VERT,
        fragmentShader: STORM_FRAG,
        uniforms: { ...U, uSize: { value: 26 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [U],
  )
  useEffect(() => () => {
    geo.dispose()
    mat.dispose()
  }, [geo, mat])
  return <points geometry={geo} material={mat} />
}

function Dust({ U, count }: { U: Uniforms; count: number }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const rnd = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 22
      pos[i * 3 + 1] = (Math.random() - 0.5) * 20
      pos[i * 3 + 2] = -Math.random() * 12 - 1
      rnd[i] = Math.random()
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1))
    return g
  }, [count])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: DUST_VERT,
        fragmentShader: DUST_FRAG,
        uniforms: { uTime: U.uTime, uPixelRatio: U.uPixelRatio, uMouse: U.uMouse, uColA: U.uColA },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [U],
  )
  useEffect(() => () => {
    geo.dispose()
    mat.dispose()
  }, [geo, mat])
  return <points geometry={geo} material={mat} />
}

/* ------------------------------------------------------------------ rig */

function Rig({ U, mobile }: { U: Uniforms; mobile: boolean }) {
  const root = useRef<THREE.Group>(null)
  const spin = useRef<THREE.Group>(null)
  const modeRefs = useRef<Record<HeroMode, THREE.Group | null>>({ chrome: null, wire: null, glass: null, storm: null })
  const state = useRef({ shown: useApp.getState().heroMode as HeroMode, scale: 1, time: 0, mouseForce: 0 })
  const size = useThree((s) => s.size)
  const gl = useThree((s) => s.gl)
  const tmpQ = useMemo(() => new THREE.Quaternion(), [])
  const tmpV = useMemo(() => new THREE.Vector3(), [])
  const target = useMemo(() => [new THREE.Color(), new THREE.Color(), new THREE.Color()], [])

  useFrame((frame, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const app = useApp.getState()
    const s = state.current
    s.time += dt * app.simSpeed
    U.uTime.value = s.time
    U.uPixelRatio.value = gl.getPixelRatio()

    // palette crossfade
    const pal = PALETTES[app.palette].gl
    target[0].set(pal[0])
    target[1].set(pal[1])
    target[2].set(pal[2])
    ;(U.uColA.value as THREE.Color).lerp(target[0], 1 - Math.exp(-4 * dt))
    ;(U.uColB.value as THREE.Color).lerp(target[1], 1 - Math.exp(-4 * dt))
    ;(U.uColC.value as THREE.Color).lerp(target[2], 1 - Math.exp(-4 * dt))

    // mode transitions: shrink → swap → grow
    if (!warm.compiled) {
      MODES.forEach((m) => modeRefs.current[m] && (modeRefs.current[m]!.visible = true))
    } else {
      if (app.heroMode !== s.shown) {
        s.scale = damp(s.scale, 0, 14, dt)
        if (s.scale < 0.03) s.shown = app.heroMode
      } else {
        s.scale = damp(s.scale, 1, 6, dt)
      }
      MODES.forEach((m) => modeRefs.current[m] && (modeRefs.current[m]!.visible = m === s.shown))
    }

    // pointer / gyro tilt + drag inertia
    const px = runtime.gyro.active ? runtime.gyro.x : runtime.pointer.x
    const py = runtime.gyro.active ? runtime.gyro.y : runtime.pointer.y
    if (!heroInput.dragging) {
      heroInput.rotY += heroInput.velY
      heroInput.rotX += heroInput.velX
      heroInput.velY *= 0.94
      heroInput.velX *= 0.94
      heroInput.rotX = damp(heroInput.rotX, 0, 1.2, dt)
    }
    heroInput.rotY += dt * 0.07 * app.simSpeed
    if (spin.current) {
      spin.current.rotation.y = damp(spin.current.rotation.y, heroInput.rotY + px * 0.45, 5, dt)
      spin.current.rotation.x = damp(spin.current.rotation.x, heroInput.rotX - py * 0.3, 5, dt)
    }

    // scroll choreography
    const hp = runtime.heroProgress
    const vel = Math.min(1, Math.abs(runtime.scrollVelocity) / 40)
    U.uScroll.value = damp(U.uScroll.value as number, hp * 0.9 + vel * 0.6, 4, dt)
    U.uStorm.value = damp(U.uStorm.value as number, vel + hp * 0.8, 3, dt)

    // pulse
    if (runtime.heroPulseRequest) {
      runtime.heroPulseRequest = false
      runtime.heroPulseAt = frame.clock.elapsedTime
    }
    const pt = frame.clock.elapsedTime - runtime.heroPulseAt
    U.uPulseT.value = pt
    U.uPulse.value = pt < 4 ? 1 : 0
    const bounce = pt < 2 ? 1 + 0.07 * Math.exp(-pt * 4) * Math.sin(pt * 22) : 1

    const aspect = size.width / size.height
    const fit = mobile || aspect < 1 ? Math.min(1, aspect * 1.05 + 0.04) : 1
    if (root.current) {
      root.current.position.x = damp(root.current.position.x, mobile || aspect < 1 ? 0 : 0.55, 4, dt)
      root.current.position.y = damp(root.current.position.y, -0.05 + hp * 1.4, 6, dt)
      root.current.scale.setScalar(s.scale * fit * bounce * (1 + hp * 0.35))
      root.current.rotation.z = damp(root.current.rotation.z, hp * 0.6, 5, dt)
    }

    // pointer direction in object space (for the local bulge)
    if (spin.current) {
      tmpV.set(px * 1.1, py * 1.1, 0.8).normalize()
      spin.current.getWorldQuaternion(tmpQ).invert()
      tmpV.applyQuaternion(tmpQ)
      ;(U.uMouseDir.value as THREE.Vector3).lerp(tmpV, 1 - Math.exp(-8 * dt)).normalize()
      if (pt < 0.05) (U.uPulseDir.value as THREE.Vector3).copy(U.uMouseDir.value as THREE.Vector3)
    }
    const pointerActive = Math.hypot(px, py) < 1.4 ? 1 : 0
    s.mouseForce = damp(s.mouseForce, pointerActive * 0.16, 3, dt)
    U.uMouseForce.value = s.mouseForce
    ;(U.uMouse.value as THREE.Vector2).set(
      damp((U.uMouse.value as THREE.Vector2).x, px, 6, dt),
      damp((U.uMouse.value as THREE.Vector2).y, py, 6, dt),
    )
  })

  const detail = mobile ? 30 : 64
  return (
    <group ref={root}>
      <group ref={spin}>
        <group ref={(g) => void (modeRefs.current.chrome = g)}>
          <LiquidChrome U={U} detail={detail} />
        </group>
        <group ref={(g) => void (modeRefs.current.wire = g)}>
          <QuantumWire U={U} detail={mobile ? 12 : 18} />
        </group>
        <group ref={(g) => void (modeRefs.current.glass = g)}>
          <RefractionGlass U={U} />
        </group>
        <group ref={(g) => void (modeRefs.current.storm = g)}>
          <ParticleStorm U={U} count={mobile ? 14000 : 42000} />
        </group>
      </group>
    </group>
  )
}

/* -------------------------------------------------------------- systems */

function Warmup() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    let cancelled = false
    const L = useLoader.getState()
    L.update('shaders', 0.2)
    const run = async () => {
      try {
        await gl.compileAsync(scene, camera)
      } catch {
        gl.compile(scene, camera)
      }
      if (cancelled) return
      useLoader.getState().update('shaders', 0.9)
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [gl, scene, camera])
  useFrame(() => {
    const L = useLoader.getState()
    if (!warm.compiled && (L.tasks.shaders?.progress ?? 0) >= 0.9) {
      warm.frames++
      // a couple of frames with every program bound guarantees the GPU has them resident
      if (warm.frames > 2) {
        warm.compiled = true
        L.done('shaders')
        L.done('scene')
      }
    }
  })
  return null
}

function Post({ mobile }: { mobile: boolean }) {
  const ca = useRef<ChromaticAberrationEffect>(null)
  const offset = useMemo(() => new THREE.Vector2(0.0006, 0.0004), [])
  useFrame(() => {
    const v = 0.0005 + Math.min(0.0045, Math.abs(runtime.scrollVelocity) * 0.00011)
    ca.current?.offset.set(v, v * 0.6)
  })
  return (
    <EffectComposer multisampling={mobile ? 0 : 4} enableNormalPass={false}>
      <Bloom mipmapBlur intensity={mobile ? 0.9 : 1.15} luminanceThreshold={0.82} luminanceSmoothing={0.18} radius={0.72} />
      <ChromaticAberration ref={ca} offset={offset} radialModulation={false} modulationOffset={0} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette eskil={false} offset={0.22} darkness={0.78} />
    </EffectComposer>
  )
}

export default function HeroScene({ active }: { active: boolean }) {
  const [mobile] = useState(isMobileViewport)
  const maxDpr = mobile ? 1.5 : Math.min(2, window.devicePixelRatio || 1)
  const [dpr, setDpr] = useState(mobile ? 1.25 : maxDpr)
  const U = useSharedUniforms()

  return (
    <Canvas
      dpr={dpr}
      frameloop={active ? 'always' : 'never'}
      camera={{ position: [0, 0, 6], fov: 35, near: 0.1, far: 60 }}
      gl={{ antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false }}
      onCreated={() => useLoader.getState().done('webgl')}
      style={{ touchAction: 'pan-y' }}
      events={undefined}
    >
      <color attach="background" args={['#060608']} />
      <PerformanceMonitor
        flipflops={3}
        onDecline={() => setDpr((d) => Math.max(0.75, +(d - 0.25).toFixed(2)))}
        onIncline={() => setDpr((d) => Math.min(maxDpr, +(d + 0.25).toFixed(2)))}
      />
      <Rig U={U} mobile={mobile} />
      <Dust U={U} count={mobile ? 500 : 1400} />
      <Post mobile={mobile} />
      <Warmup />
      <StatsProbe id="hero" />
    </Canvas>
  )
}
