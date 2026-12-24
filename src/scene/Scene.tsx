import { Suspense, use, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, DepthOfField, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { useSettings } from '@/stores/settings'
import { useView } from '@/stores/view'
import { Board } from './board/Board'
import { Marks } from './board/Marks'
import { CameraRig } from './camera/CameraRig'
import { Sparks } from './effects/Sparks'
import { Passes } from './passes'
import { Pieces } from './pieces/Pieces'
import { QUALITY, type Quality } from './quality'
import { loadNoise } from './sky/clouds'
import { Mist } from './sky/Mist'
import { buildEnvironment, SUN } from './sky/sky'

const noiseReady = loadNoise()

export default function Scene() {
  const name = useSettings((s) => s.quality), quality = QUALITY[name]
  const [life, setLife] = useState(0)
  return (
    <Canvas
      key={`${quality.effects} ${life}`}      // edge smoothing is fixed when a canvas is made
      dpr={[.75, quality.pixels]}
      camera={{ near: .1, far: 200, fov: 38 }}
      gl={{ antialias: !quality.effects, powerPreference: 'high-performance', stencil: false }}
      shadows="percentage"
      onCreated={({ gl }) => {
        gl.toneMappingExposure = 1.15; gl.shadowMap.autoUpdate = false
        // the graphics card can drop a page, for example after sleep. The loading screen covers it, and the scene is built again
        const { domElement: dom } = gl
        dom.addEventListener('webglcontextlost', () => { if (dom.isConnected) { dom.style.visibility = 'hidden'; useView.setState({ ready: false }) } })
        dom.addEventListener('webglcontextrestored', () => { if (dom.isConnected) setLife((n) => n + 1) })
      }}
    >
      <Suspense fallback={null}>
        <World quality={quality} />
      </Suspense>
      <CameraRig />
    </Canvas>
  )
}

function World({ quality }: { quality: Quality }) {
  const noise = use(noiseReady)
  const { gl, scene, camera } = useThree()
  const passes = useMemo(() => new Passes(noise), [noise])
  useEffect(() => () => passes.dispose(), [passes])

  useEffect(() => {
    const light = buildEnvironment(gl)
    scene.environment = light
    return () => { scene.environment = null; light.dispose() }
  }, [gl, scene])

  const size = useMemo(() => new THREE.Vector2(), [])
  const count = useRef({ frames: 0, since: 0, shown: 0 })
  useFrame(({ clock }) => {
    gl.getDrawingBufferSize(size)
    passes.resize(size.x, size.y, quality)
    if (count.current.shown < 4) gl.shadowMap.needsUpdate = true
    passes.render(gl, scene, camera, clock.elapsedTime)
    // the real frame rate, once a second
    const c = count.current, now = performance.now()
    if (++c.shown === 4) useView.getState().setReady()
    c.frames++
    if (!c.since) { c.since = now; c.frames = 0 }
    if (now - c.since >= 1000) {
      useView.setState({ speed: { fps: Math.round((c.frames * 1000) / (now - c.since)), width: size.x, height: size.y } })
      c.since = now; c.frames = 0
    }
  })

  return (
    <>
      <Lights />
      <primitive object={passes.clouds.back} />
      <Board mirror={passes.mirror} />
      <Marks />
      <Pieces passes={passes} quality={quality} />
      <Mist noise={noise} />
      <primitive object={passes.clouds.front} />
      <Sparks />
      {quality.effects && <Effects quality={quality} />}
    </>
  )
}

function Lights() {
  const at = useMemo(() => SUN.clone().multiplyScalar(16).setY(6.4), [])
  return (
    <>
      <directionalLight
        color="#ffd9b4" intensity={1.45} position={at} castShadow
        shadow-mapSize={[2048, 2048]} shadow-radius={5} shadow-bias={-.0006} shadow-normalBias={.02}
        shadow-camera-left={-6.6} shadow-camera-right={6.6} shadow-camera-top={6.6} shadow-camera-bottom={-6.6} shadow-camera-near={2} shadow-camera-far={34}
      />
      <directionalLight color="#cfdde0" intensity={.5} position={[5, 9, 9]} />
    </>
  )
}

function Effects({ quality }: { quality: Quality }) {
  const close = useView((s) => s.view === 'close')
  const target = useMemo(() => new THREE.Vector3(.1, .7, 3.2), [])
  return (
    <EffectComposer multisampling={4}>
      <Bloom mipmapBlur intensity={.55} luminanceThreshold={.85} luminanceSmoothing={.35} radius={.7} />
      {quality.focus && close ? <DepthOfField target={target} worldFocusRange={3.2} bokehScale={3.4} /> : <></>}
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  )
}
