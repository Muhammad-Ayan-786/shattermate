import * as THREE from 'three'

/* Renders the pieces mirrored in the board's surface (y = 0). */
export class Mirror {
  constructor(size) {
    this.target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, samples: 2 })
    this.texture = this.target.texture
    this.matrix = new THREE.Matrix4()
    this.camera = new THREE.PerspectiveCamera()
    this.flip = new THREE.Matrix4().makeScale(1, -1, 1)
    this.plane = new THREE.Plane()
    this.clear = new THREE.Color()
  }

  resize(w, h) { this.target.setSize(Math.max(2, Math.round(w)), Math.max(2, Math.round(h))) }

  render(renderer, scene, camera, pieces) {
    const cam = this.camera
    camera.updateMatrixWorld()
    // reflect the camera, then flip its own up axis so triangles keep their winding
    cam.matrixAutoUpdate = false
    cam.matrixWorldAutoUpdate = false
    cam.matrixWorld.multiplyMatrices(this.flip, camera.matrixWorld).multiply(this.flip)
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert()
    cam.projectionMatrix.copy(camera.projectionMatrix)
    cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
    this.matrix.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse)

    const hidden = []
    for (const o of scene.children) if (o !== pieces && !o.isLight && o.visible) { o.visible = false; hidden.push(o) }
    pieces.traverse((o) => { if (o.isMesh) { o.userData.kept = o.material; if (o.userData.mirrorMaterial) o.material = o.userData.mirrorMaterial; else { o.visible = false; hidden.push(o) } } })
    const alpha = renderer.getClearAlpha(), autoShadow = renderer.shadowMap.autoUpdate
    renderer.getClearColor(this.clear)
    renderer.shadowMap.autoUpdate = false
    renderer.setClearColor(0x000000, 0)
    renderer.setRenderTarget(this.target)
    renderer.clear()
    renderer.render(scene, cam)
    renderer.setRenderTarget(null)
    renderer.setClearColor(this.clear, alpha)
    renderer.shadowMap.autoUpdate = autoShadow
    pieces.traverse((o) => { if (o.isMesh) o.material = o.userData.kept })
    for (const o of hidden) o.visible = true
  }
}
