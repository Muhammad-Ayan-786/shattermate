import * as THREE from 'three'

/* The pieces, seen upside down in the polished board (y = 0). */
export class Mirror {
  readonly target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
  readonly matrix = new THREE.Matrix4()
  private camera = new THREE.PerspectiveCamera()
  private flip = new THREE.Matrix4().makeScale(1, -1, 1)

  constructor() { this.camera.matrixAutoUpdate = this.camera.matrixWorldAutoUpdate = false }

  resize(w: number, h: number) { this.target.setSize(Math.max(2, Math.round(w)), Math.max(2, Math.round(h))) }

  aim(camera: THREE.Camera) {
    const cam = this.camera
    // reflect the camera, then flip its own up axis so triangles keep their winding
    cam.matrixWorld.multiplyMatrices(this.flip, camera.matrixWorld).multiply(this.flip)
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert()
    cam.projectionMatrix.copy(camera.projectionMatrix)
    cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
    this.matrix.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse)
    return cam
  }

  dispose() { this.target.dispose() }
}
