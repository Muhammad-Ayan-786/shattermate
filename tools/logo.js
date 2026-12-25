/* Draws the logo in 3D for tools/photos.mjs: chiselled letters and the game's own kings. Not part of the game. */
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { shapesOf } from '/src/scene/models.ts'
import { glassMaterial, obsidianMaterial, wallMaterial, glassInputs } from '/src/scene/pieces/glass.ts'
import plan from './logo.json'

const gl = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; gl.setClearColor(0, 0)
document.body.append(gl.domElement)

/* A small studio. An edge that faces up shows what is above it, one that faces left shows the left: so the light
   comes from above and the left, as in every carved letter. `cool`: a paler sky, for the glass. */
function studio(cool) {
  const s = new THREE.Scene()
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide,
    vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 v; void main(){ vec3 d = normalize(v); float h = d.y;
      vec3 c = h > 0.0 ? mix(${cool ? 'vec3(.80, .74, .66), vec3(.30, .44, .58)' : 'vec3(.55, .42, .29), vec3(.10, .15, .20)'}, smoothstep(0.0, .55, h)) : mix(${cool ? 'vec3(.46, .44, .42), vec3(.05, .07, .10)' : 'vec3(.30, .20, .12), vec3(.05, .032, .018)'}, smoothstep(0.0, -.5, h));
      gl_FragColor = vec4(c, 1.0); }` })))
  const lamp = (color, power, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m) }
  lamp('#fff3dc', 5.5, 34, 26, -4, 24, 5)
  lamp('#ffdca8', 3.4, 14, 30, -26, 4, 3)
  lamp('#e8d2b0', 1.5, 10, 26, 26, 2, 3)
  lamp('#ffffff', 4, 2.2, 20, -13, 5, 22)
  lamp('#dcebf7', 4, 1.6, 20, 15, 5, 21)
  return new THREE.PMREMGenerator(gl).fromScene(s, .015).texture
}
const env = studio(false), pale = studio(true)
const shapes = shapesOf(await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/public/models/pieces.glb').catch(() => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/models/pieces.glb')))
const kingShape = shapes.k ?? shapes.king ?? shapes[Object.keys(shapes).find((n) => /^k(ing)?$/i.test(n))]
if (!kingShape) throw new Error('no king among ' + Object.keys(shapes))
kingShape.computeBoundingBox()
const tall = kingShape.boundingBox.max.y - kingShape.boundingBox.min.y, U = tall / 138       // the logo is measured with a king 138 high

const gold = new THREE.MeshPhysicalMaterial({ color: '#d2a659', metalness: 1, roughness: .24, envMapIntensity: 1.0 })
const marble = await new THREE.TextureLoader().loadAsync('/textures/marble.webp')
marble.wrapS = marble.wrapT = THREE.RepeatWrapping; marble.colorSpace = THREE.SRGBColorSpace; marble.repeat.setScalar(1 / 260); marble.anisotropy = 8
const FACES = {
  ivory: new THREE.MeshPhysicalMaterial({ map: marble, emissiveMap: marble, color: '#fbf2e0', roughness: .42, clearcoat: .6, clearcoatRoughness: .2, envMapIntensity: .8, emissive: '#fff4e0', emissiveIntensity: .5 }),
  obsidian: new THREE.MeshPhysicalMaterial({ color: '#07070a', roughness: .1, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.2 }),
}
function letters(face, { bevel = 2.0, deep = 8 } = {}) {
  const g = new THREE.Group()
  for (const rings of plan.letters) {
    const area = (r) => THREE.ShapeUtils.area(r.map(([x, y]) => ({ x, y }))), big = rings.reduce((a, b) => (Math.abs(area(b)) > Math.abs(area(a)) ? b : a))
    const shape = new THREE.Shape(big.map(([x, y]) => new THREE.Vector2(x, y)))
    shape.holes = rings.filter((r) => r !== big).map((r) => new THREE.Path(r.map(([x, y]) => new THREE.Vector2(x, y))))
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel * .95, bevelSegments: 1, curveSegments: 1 }), [FACES[face], gold])
    g.add(mesh)
  }
  g.scale.setScalar(U); g.position.set(-plan.wide / 2 * U, 0, -deep * U)
  return g
}
/* A king standing on y = 0, leaning towards the other one. */
function king(white, lean, inputs, rim, tone = white ? '#8d8574' : '#d9ad5e') {
  const g = new THREE.Group(), y = -kingShape.boundingBox.min.y
  const mesh = new THREE.Mesh(kingShape, white ? glassMaterial(inputs) : obsidianMaterial())
  if (white) mesh.material.envMap = pale
  mesh.position.y = y; g.add(mesh); g.userData.mesh = mesh
  if (rim) {              // a thin edge of gold (or dark, round the glass), so each king stands clear of any sky
    const edge = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { wide: { value: rim }, tone: { value: new THREE.Color(tone) } },
      vertexShader: 'uniform float wide; varying float h; void main(){ h = position.y; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vec2 n = normalize((projectionMatrix * vec4(normalMatrix * normal, 0.0)).xy + 1e-5); gl_Position = p; gl_Position.xy += n * wide * p.w * vec2(projectionMatrix[0][0] / projectionMatrix[1][1], 1.0); gl_Position.z += .0005 * p.w; }',
      fragmentShader: 'uniform vec3 tone; varying float h; void main(){ gl_FragColor = vec4(tone * (.75 + .5 * smoothstep(0.0, 2.0, h)), 1.0); }' })
    const e = new THREE.Mesh(kingShape, edge); e.position.y = y; g.add(e); g.userData.edge = e
  }
  g.rotation.z = -lean
  return g
}

/* what: letters, left, right or all. Everything is drawn from the same place, so the layers fit on each other. */
window.logo = async ({ what = 'all', width = 1920, face = 'ivory', rim = .006, quality = .9 }) => {
  const scene = new THREE.Scene(); scene.environment = env
  scene.add(new THREE.DirectionalLight('#fff0d8', 1.6).translateX(-3).translateY(5).translateZ(6))
  const W = (plan.wide + 14) * U, H = 158 * U, aspect = W / H, fov = 5
  const camera = new THREE.PerspectiveCamera(fov, aspect, .1, 200), far = H / 2 / Math.tan(fov * Math.PI / 360), mid = 64 * U
  camera.position.set(0, mid + far * .07, far); camera.lookAt(0, mid, 0); camera.updateMatrixWorld()
  const up = 2, w = width * up, h = Math.round(width / aspect) * up
  gl.setPixelRatio(1); gl.setSize(w, h, false)
  const inputs = glassInputs(); inputs.behind.value = new THREE.DataTexture(new Uint8Array(4), 1, 1); inputs.behind.value.needsUpdate = true
  inputs.toScreen.value.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1); inputs.screen.value.set(w, h)
  if (what === 'all' || what === 'letters') scene.add(letters(face))
  const kings = plan.kings.map((x, i) => { const k = king(i === 0, plan.kings.length > 1 ? (i ? -.12 : .12) : 0, inputs, rim); k.position.set((x - plan.wide / 2) * U, 0, (i ? .0 : .02)); k.visible = what === 'all' || what === (i ? 'right' : 'left'); scene.add(k); return k })
  const white = kings[0]
  if (white?.visible) {
    const walls = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }), only = new THREE.Scene(), copy = new THREE.Mesh(kingShape, wallMaterial())
    white.updateMatrixWorld(true); white.userData.mesh.updateMatrixWorld(true); copy.matrixAutoUpdate = false; copy.matrix.copy(white.userData.mesh.matrixWorld); only.add(copy)
    gl.setRenderTarget(walls); gl.clear(); gl.render(only, camera); gl.setRenderTarget(null)
    inputs.walls.value = walls.texture
  }
  gl.render(scene, camera)
  return shrink(gl.domElement, w / up, h / up, quality)
}
/* The tab icon: the same two kings, close up and with a bold edge, because it is seen 16 dots high. */
window.icon = async ({ size = 32, lean = .17, apart = .255, high = .56, from = .765, edge = .04, light = 1.7, quality = 'png', ground = null }) => {
  const w = 1024, H = tall * high, fov = 5, camera = new THREE.PerspectiveCamera(fov, 1, .1, 200), far = H / 2 / Math.tan(fov * Math.PI / 360), mid = tall * from
  camera.position.set(0, mid + far * .07, far); camera.lookAt(0, mid, 0); camera.updateMatrixWorld()
  gl.setPixelRatio(1); gl.setSize(w, w, false)
  const sheet = new OffscreenCanvas(w, w), pen = sheet.getContext('2d')
  if (ground) { pen.fillStyle = ground; pen.fillRect(0, 0, w, w) }
  for (const white of [false, true]) {
    const scene = new THREE.Scene(), inputs = glassInputs(); scene.environment = env
    scene.add(new THREE.DirectionalLight('#fff0d8', 2).translateX(-3).translateY(5).translateZ(6))
    inputs.behind.value = new THREE.DataTexture(new Uint8Array(4), 1, 1); inputs.behind.value.needsUpdate = true
    inputs.toScreen.value.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1); inputs.screen.value.set(w, w)
    const one = king(white, white ? lean : -lean, inputs, 0); one.position.x = (white ? -apart : apart) * tall; scene.add(one)
    const walls = new THREE.WebGLRenderTarget(w, w, { type: THREE.HalfFloatType }), only = new THREE.Scene(), copy = new THREE.Mesh(kingShape, wallMaterial())
    one.updateMatrixWorld(true); copy.matrixAutoUpdate = false; copy.matrix.copy(one.userData.mesh.matrixWorld); only.add(copy)
    gl.setRenderTarget(walls); gl.clear(); gl.render(only, camera); gl.setRenderTarget(null); inputs.walls.value = walls.texture
    gl.toneMappingExposure *= light; gl.render(scene, camera); gl.toneMappingExposure /= light
    // the edge is the king's own outline, drawn all round
    const shape = new OffscreenCanvas(w, w), ink = shape.getContext('2d'), tone = ink.createLinearGradient(0, 0, 0, w)
    if (white) tone.addColorStop(0, '#23252b'); else { tone.addColorStop(0, '#ffe3a1'); tone.addColorStop(.55, '#f0b955'); tone.addColorStop(1, '#c98f35') }
    ink.drawImage(gl.domElement, 0, 0); ink.globalCompositeOperation = 'source-in'; ink.fillStyle = tone; ink.fillRect(0, 0, w, w)
    const r = edge * w * (white ? .72 : 1)
    for (let a = 0; a < 48; a++) pen.drawImage(shape, Math.cos(a * Math.PI / 24) * r, Math.sin(a * Math.PI / 24) * r)
    pen.drawImage(gl.domElement, 0, 0)
  }
  return shrink(sheet, size, size, quality)
}
async function shrink(from, w, h, quality) {
  const picture = await createImageBitmap(from, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }), canvas = new OffscreenCanvas(w, h)
  canvas.getContext('2d').drawImage(picture, 0, 0)
  const type = quality === 'png' ? { type: 'image/png' } : { type: 'image/webp', quality }
  const bytes = new Uint8Array(await (await canvas.convertToBlob(type)).arrayBuffer())
  let text = ''; for (const b of bytes) text += String.fromCharCode(b)
  return { w, h, data: btoa(text) }
}
document.title = 'ready'
