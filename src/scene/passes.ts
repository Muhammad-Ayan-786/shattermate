import * as THREE from 'three'
import { Mirror } from './board/mirror'
import { glassInputs, mirrorGlass, mirrorObsidian, wallMaterial } from './pieces/glass'
import type { Quality } from './quality'
import type { Clouds } from './sky/clouds'

/* The pictures drawn before the main one: clouds, the reflection in the board, and what the glass looks through. */
export class Passes {
  clouds: Clouds | null = null          // none inside the hall
  readonly mirror = new Mirror()
  readonly glass = glassInputs()
  white: THREE.Group | null = null
  black: THREE.Group | null = null
  private behind = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
  private walls = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })
  private wall = wallMaterial()
  private mirrorWhite = mirrorGlass()
  private mirrorBlack = mirrorObsidian()
  private half = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1)
  private kept = new Map<THREE.Object3D, boolean>()
  private clear = new THREE.Color()
  private seen = new THREE.Matrix4()          // where the camera was, for the pictures there are now
  private now = new THREE.Matrix4()
  private rest = 0            // frames in which nothing moved
  private quality: Quality | null = null
  private crumb = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshDepthMaterial({ side: THREE.BackSide }))     // same program as three.js's own shadows ...
  private gloom = new THREE.Scene().add(Object.assign(new THREE.AmbientLight(), { castShadow: true }))          // ... which are drawn with shadows on, but before any lamp is counted

  constructor() {
    this.glass.behind.value = this.behind.texture
    this.glass.walls.value = this.walls.texture
  }

  resize(w: number, h: number, q: Quality) {
    if (this.quality !== q || this.glass.screen.value.x !== w || this.glass.screen.value.y !== h) this.rest = 0
    this.quality = q
    this.clouds?.resize(w * q.clouds, h * q.clouds)
    this.mirror.resize(w * q.mirror, h * q.mirror)
    this.behind.setSize(Math.round(w * q.behind), Math.round(h * q.behind))
    this.walls.setSize(Math.round(w * q.walls), Math.round(h * q.walls))
    this.glass.screen.value.set(w, h)
  }

  /* Hands every drawing program to the graphics driver at once. It works on them side by side while the page stays free;
     drawing straight away would make it wait for each in turn, which took over 7 seconds. */
  prepare(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, { effects }: Quality) {
    const { white, black } = this, before = gl.getRenderTarget()
    if (!white || !black) return
    this.rest = 0
    this.clouds?.prepare(gl)
    gl.setRenderTarget(this.mirror.target)
    dress(white, this.mirrorWhite); dress(black, this.mirrorBlack)
    gl.compile(white, camera, scene); gl.compile(black, camera, scene)
    dress(white, this.wall)
    gl.compile(white, camera, scene)
    undress(white); undress(black)
    gl.setRenderTarget(this.behind)
    gl.compile(this.crumb, camera, this.gloom)
    for (const o of scene.children) if (effects || o !== white) gl.compile(o, camera, scene)
    gl.setRenderTarget(before)
    if (!effects) gl.compile(scene, camera)
  }

  render(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, time: number) {
    const { white, black } = this
    if (!white || !black) return
    camera.updateMatrixWorld()
    this.clouds?.render(gl, camera, time)

    // Reflections and the inside of the glass only change when the camera or a piece moves. The rest behind the glass drifts slowly.
    // A piece that moves asks for new shadows; flying chunks do not, but they are no pieces.
    this.now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const same = this.now.equals(this.seen) && !gl.shadowMap.needsUpdate && whole(white) && whole(black)
    this.seen.copy(this.now); this.rest = same ? this.rest + 1 : 0
    const slim = this.quality!.slim, still = !this.quality!.whole && this.rest > 2
    if (still && this.rest % 3) { shape(white, slim); shape(black, slim); return }

    const before = gl.getRenderTarget(), alpha = gl.getClearAlpha()
    gl.getClearColor(this.clear)
    gl.setClearColor(0x000000, 0)

    if (!still) {
      // 1. the pieces upside down, as light twins: the stone is not polished well enough to tell
      this.only(scene, white, black)
      shape(white, true); shape(black, true)
      dress(white, this.mirrorWhite); dress(black, this.mirrorBlack)
      this.draw(gl, this.mirror.target, scene, this.mirror.aim(camera))
      undress(white); undress(black)

      // 2. the far wall of every glass piece
      black.visible = false
      shape(white, slim)
      dress(white, this.wall)
      this.draw(gl, this.walls, scene, camera)
      undress(white)
      this.restore()
    }

    // 3. everything except the glass
    shape(white, slim); shape(black, slim)
    white.visible = false
    this.draw(gl, this.behind, scene, camera)
    white.visible = true
    this.glass.toScreen.value.multiplyMatrices(this.half, camera.projectionMatrix).multiply(camera.matrixWorldInverse)

    gl.setClearColor(this.clear, alpha)
    gl.setRenderTarget(before)
  }

  private draw(gl: THREE.WebGLRenderer, to: THREE.WebGLRenderTarget, scene: THREE.Scene, camera: THREE.Camera) {
    gl.setRenderTarget(to)
    gl.clear()
    gl.render(scene, camera)
  }

  private only(scene: THREE.Scene, ...shown: THREE.Object3D[]) {
    for (const o of scene.children) {
      this.kept.set(o, o.visible)
      if (!shown.includes(o) && !(o instanceof THREE.Light)) o.visible = false
    }
  }
  private restore() { for (const [o, v] of this.kept) o.visible = v; this.kept.clear() }

  dispose() {
    this.mirror.dispose(); this.behind.dispose(); this.walls.dispose()
    this.crumb.geometry.dispose(); this.crumb.material.dispose(); this.wall.dispose(); this.mirrorWhite.dispose(); this.mirrorBlack.dispose()
  }
}

/* What a mesh looks like in the main picture. The passes dress it differently for a moment, then put this back. */
export function wear(mesh: THREE.Mesh, material: THREE.Material) { mesh.material = mesh.userData.look = material }

const whole = (group: THREE.Group) => { for (const o of group.children) if (!o.userData.piece) return false; return true }
function shape(group: THREE.Group, light: boolean) {
  for (const o of group.children) { const { light: few, full } = o.userData; if (full) (o as THREE.Mesh).geometry = light ? few : full }
}
function undress(group: THREE.Group) {
  for (const o of group.children) (o as THREE.Mesh).material = o.userData.look
}
function dress(group: THREE.Group, material: THREE.Material) {
  for (const o of group.children) (o as THREE.Mesh).material = material
}
