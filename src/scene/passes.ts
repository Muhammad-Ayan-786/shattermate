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
  private crumb = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshDepthMaterial({ side: THREE.BackSide }))     // same program as three.js's own shadows ...
  private gloom = new THREE.Scene().add(Object.assign(new THREE.AmbientLight(), { castShadow: true }))          // ... which are drawn with shadows on, but before any lamp is counted

  constructor() {
    this.glass.behind.value = this.behind.texture
    this.glass.walls.value = this.walls.texture
  }

  resize(w: number, h: number, q: Quality) {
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

    const before = gl.getRenderTarget(), alpha = gl.getClearAlpha()
    gl.getClearColor(this.clear)
    gl.setClearColor(0x000000, 0)

    // 1. the pieces upside down
    this.only(scene, white, black)
    dress(white, this.mirrorWhite); dress(black, this.mirrorBlack)
    this.draw(gl, this.mirror.target, scene, this.mirror.aim(camera))
    undress(white); undress(black)

    // 2. the far wall of every glass piece
    black.visible = false
    dress(white, this.wall)
    this.draw(gl, this.walls, scene, camera)
    undress(white)
    this.restore()

    // 3. everything except the glass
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

function undress(group: THREE.Group) {
  for (const o of group.children) (o as THREE.Mesh).material = o.userData.look
}
function dress(group: THREE.Group, material: THREE.Material) {
  for (const o of group.children) (o as THREE.Mesh).material = material
}
