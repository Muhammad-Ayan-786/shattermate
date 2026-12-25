import { Suspense, use, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, DepthOfField, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { useSettings } from '@/stores/settings'
import { useShownTheme, useView } from '@/stores/view'
import { Board } from './board/Board'
import { Marks } from './board/Marks'
import { CameraRig } from './camera/CameraRig'
import { Sparks } from './effects/Sparks'
import { Passes } from './passes'
import { Pieces } from './pieces/Pieces'
import { QUALITY, type Quality } from './quality'
import { Clouds, loadNoise } from './sky/clouds'
import { Mist } from './sky/Mist'
import { buildEnvironment } from './sky/sky'
import { Hall } from './themes/Hall'
import { THEMES, type Theme } from './themes/themes'

const noiseReady = loadNoise()

export default function Scene() {
  const name = useSettings((s) => s.quality), quality = QUALITY[name]
  const [life, setLife] = useState(0), theme = useTheme()
  return (
    <Canvas
      key={`${quality.effects} ${life}`}      // edge smoothing is fixed when a canvas is made
      dpr={[.75, quality.pixels]}
      camera={{ near: .1, far: 200, fov: 38 }}
      gl={{ antialias: !quality.effects, powerPreference: 'high-performance', stencil: false }}
      shadows="percentage"
      onCreated={({ gl }) => {
        gl.shadowMap.autoUpdate = false
        // the graphics card can drop a page, for example after sleep. The loading screen covers it, and the scene is built again
        const { domElement: dom } = gl
        dom.addEventListener('webglcontextlost', () => { if (dom.isConnected) { dom.style.visibility = 'hidden'; useView.setState({ ready: false }) } })
        dom.addEventListener('webglcontextrestored', () => { if (dom.isConnected) setLife((n) => n + 1) })
      }}
    >
      <Suspense fallback={null}>
        <World quality={quality} theme={theme} />
      </Suspense>
      <CameraRig />
    </Canvas>
  )
}

/* The theme on show. When another is chosen the picture goes dark first, and World lights it again. */
function useTheme(): Theme {
  const wanted = useShownTheme(), [shown, setShown] = useState(wanted)
  useEffect(() => {
    if (wanted === shown) return
    useView.setState({ veiled: true })
    const wait = setTimeout(() => setShown(wanted), 320)
    return () => { clearTimeout(wait); if ((useView.getState().place ?? useSettings.getState().theme) === shown) useView.setState({ veiled: false }) }
  }, [wanted, shown])
  return THEMES[shown]
}

function World({ quality, theme }: { quality: Quality; theme: Theme }) {
  const noise = use(noiseReady)
  const { gl, scene, camera } = useThree()
  const passes = useMemo(() => new Passes(), []), clouds = useMemo(() => theme.clouds && new Clouds(noise, theme, theme.clouds), [noise, theme])
  useEffect(() => () => passes.dispose(), [passes])

  useLayoutEffect(() => {
    passes.clouds = clouds
    return () => { passes.clouds = null; clouds?.dispose() }
  }, [passes, clouds])

  const count = useRef({ frames: 0, since: 0, shown: 0 })
  useLayoutEffect(() => {
    const light = buildEnvironment(gl, theme, noise)
    scene.environment = light.texture; gl.toneMappingExposure = theme.exposure
    if (count.current.shown > 3) { count.current.shown = -9; useView.setState({ veiled: true }) }       // let the clouds gather before showing them
    return () => { scene.environment = null; light.dispose() }
  }, [gl, scene, theme, noise])

  const size = useMemo(() => new THREE.Vector2(), [])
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
      <Lights theme={theme} />
      {clouds ? <primitive key={`back ${theme.name}`} object={clouds.back} /> : <Hall theme={theme} noise={noise} />}
      <Board mirror={passes.mirror} ember={theme.ember} />
      <Marks />
      <Pieces passes={passes} quality={quality} theme={theme} />
      <Mist key={`mist ${theme.name}`} noise={noise} look={theme.mist} />
      {clouds && <primitive key={`front ${theme.name}`} object={clouds.front} />}
      {clouds && <Sparks />}
      {quality.effects && <Effects quality={quality} />}
    </>
  )
}

function Lights({ theme: { light, fill } }: { theme: Theme }) {
  return (
    <>
      <directionalLight
        color={light.color} intensity={light.power} position={light.at} castShadow
        shadow-mapSize={[2048, 2048]} shadow-radius={5} shadow-bias={-.0006} shadow-normalBias={.02}
        shadow-camera-left={-6.6} shadow-camera-right={6.6} shadow-camera-top={6.6} shadow-camera-bottom={-6.6} shadow-camera-near={2} shadow-camera-far={34}
      />
      <directionalLight color={fill.color} intensity={fill.power} position={[5, 9, 9]} />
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
