/* Packs the shapes in public/models to about a third of their size, without changing them, and gives every piece a light
   twin for reflections and phones. Run it after any of the build_*.py tools that write a .glb: node tools/pack_models.mjs */
import { readFileSync, writeFileSync } from 'node:fs'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

const NAME = 'EXT_meshopt_compression'
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready])
function write(path, doc, parts, at) {
  let json = Buffer.from(JSON.stringify(doc)); json = Buffer.concat([json, Buffer.alloc(-json.length & 3, ' ')])
  const head = Buffer.alloc(20), mid = Buffer.alloc(8)
  head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + at, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16)
  mid.writeUInt32LE(at, 0); mid.write('BIN\0', 4)
  writeFileSync(path, Buffer.concat([head, json, mid, ...parts]))
  return Math.round((28 + json.length + at) / 1024)
}
for (const file of ['pieces', 'shards', 'board']) {
  const path = new URL(`../public/models/${file}.glb`, import.meta.url), glb = readFileSync(path)
  const long = glb.readUInt32LE(12), doc = JSON.parse(glb.subarray(20, 20 + long)), bin = glb.subarray(28 + long)
  if (doc.extensionsUsed.includes(NAME)) { console.log(file, 'is packed already'); continue }
  const bytes = (i) => { const v = doc.bufferViews[doc.accessors[i].bufferView]; return new Uint8Array(bin.subarray(v.byteOffset, v.byteOffset + v.byteLength)) }
  const parts = [], views = []
  let at = 0, loose = 0
  const add = (data, count, stride, mode, target) => {
    const packed = MeshoptEncoder.encodeGltfBuffer(data, count, stride, mode)
    views.push({
      buffer: 1, byteOffset: loose, byteLength: count * stride, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), target,
      extensions: { [NAME]: { buffer: 0, byteOffset: at, byteLength: packed.length, byteStride: stride, count, mode } },
    })
    const gap = -packed.length & 3
    parts.push(packed, new Uint8Array(gap)); at += packed.length + gap; loose += count * stride + (-(count * stride) & 3)
    return views.length - 1
  }
  for (const { primitives: [p] } of doc.meshes) {
    const index = doc.accessors[p.indices], raw = bytes(p.indices).slice(), triangles = Uint32Array.from(index.componentType === 5123 ? new Uint16Array(raw.buffer) : new Uint32Array(raw.buffer))
    const [place, count] = MeshoptEncoder.reorderMesh(triangles, true, true)       // neighbours next to each other pack smaller, and draw faster
    for (const name of ['POSITION', 'NORMAL']) {
      const old = bytes(p.attributes[name]), next = new Uint8Array(count * 8), a = doc.accessors[p.attributes[name]]
      for (let i = 0; i < a.count; i++) if (place[i] !== 0xffffffff) next.set(old.subarray(i * 8, i * 8 + 8), place[i] * 8)
      a.count = count; a.bufferView = add(next, count, 8, 'ATTRIBUTES', 34962)
    }
    const wide = index.componentType !== 5123, out = wide ? triangles : Uint16Array.from(triangles)
    index.bufferView = add(new Uint8Array(out.buffer), out.length, wide ? 4 : 2, 'TRIANGLES', 34963)
  }
  doc.bufferViews = views
  doc.buffers = [{ byteLength: at }, { byteLength: loose, extensions: { [NAME]: { fallback: true } } }]
  doc.extensionsUsed.push(NAME); doc.extensionsRequired.push(NAME)
  console.log(file, Math.round(glb.length / 1024), 'KB →', write(path, doc, parts, at), 'KB')
}

/* The light twins use the same corners as the full pieces, only fewer of them, so all that is added is a list of triangles. */
const LIGHT = .2, ROUND = .35          // how many triangles stay, and how much the way the surface faces counts against its place
{
  const path = new URL('../public/models/pieces.glb', import.meta.url), glb = readFileSync(path), long = glb.readUInt32LE(12), doc = JSON.parse(glb.subarray(20, 20 + long)), bin = glb.subarray(28 + long)
  if (doc.meshes.some((m) => m.name.endsWith('_light'))) console.log('pieces have their light twins already')
  else {
    const open = (i) => {
      const v = doc.bufferViews[doc.accessors[i].bufferView], e = v.extensions[NAME], out = new Uint8Array(e.count * e.byteStride)
      MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, bin.subarray(e.byteOffset, e.byteOffset + e.byteLength), e.mode, e.filter)
      return out
    }
    const places = (i) => { const b = new Int16Array(open(i).buffer), out = new Float32Array(b.length / 4 * 3); for (let n = 0; n < b.length / 4; n++) for (let k = 0; k < 3; k++) out[n * 3 + k] = b[n * 4 + k] / 32767; return out }
    const parts = [bin.subarray(0, doc.buffers[0].byteLength)]
    let at = doc.buffers[0].byteLength, loose = doc.buffers[1].byteLength
    for (const node of [...doc.nodes]) {
      const { primitives: [p] } = doc.meshes[node.mesh], full = Uint32Array.from(new Uint16Array(open(p.indices).buffer, 0, doc.accessors[p.indices].count))
      const [few, off] = MeshoptSimplifier.simplifyWithAttributes(full, places(p.attributes.POSITION), 3, places(p.attributes.NORMAL), 3, [ROUND, ROUND, ROUND], null, Math.round(full.length * LIGHT / 3) * 3, .02)
      MeshoptEncoder.optimizeVertexCache?.(few, doc.accessors[p.attributes.POSITION].count)
      const list = Uint16Array.from(few), packed = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(list.buffer), list.length, 2, 'TRIANGLES'), gap = -packed.length & 3, size = list.length * 2
      doc.bufferViews.push({ buffer: 1, byteOffset: loose, byteLength: size, target: 34963, extensions: { [NAME]: { buffer: 0, byteOffset: at, byteLength: packed.length, byteStride: 2, count: list.length, mode: 'TRIANGLES' } } })
      doc.accessors.push({ bufferView: doc.bufferViews.length - 1, componentType: 5123, count: list.length, type: 'SCALAR' })
      doc.meshes.push({ name: `${node.name}_light`, primitives: [{ ...p, indices: doc.accessors.length - 1 }] })
      doc.nodes.push({ ...node, name: `${node.name}_light`, mesh: doc.meshes.length - 1 }); doc.scenes[0].nodes.push(doc.nodes.length - 1)
      parts.push(packed, new Uint8Array(gap)); at += packed.length + gap; loose += size + (-size & 3)
      console.log(node.name, full.length / 3, '→', few.length / 3, 'triangles, off by', (off * 100).toFixed(2), '%')
    }
    doc.buffers[0].byteLength = at; doc.buffers[1].byteLength = loose
    console.log('pieces with light twins', write(path, doc, parts, at), 'KB')
  }
}
