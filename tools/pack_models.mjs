/* Packs the shapes in public/models to about a third of their size, without changing them. Run it after any of the
   build_*.py tools that write a .glb: node tools/pack_models.mjs */
import { readFileSync, writeFileSync } from 'node:fs'
import { MeshoptEncoder } from 'meshoptimizer'

const NAME = 'EXT_meshopt_compression'
await MeshoptEncoder.ready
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
  let json = Buffer.from(JSON.stringify(doc)); json = Buffer.concat([json, Buffer.alloc(-json.length & 3, ' ')])
  const head = Buffer.alloc(20), mid = Buffer.alloc(8)
  head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + at, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16)
  mid.writeUInt32LE(at, 0); mid.write('BIN\0', 4)
  writeFileSync(path, Buffer.concat([head, json, mid, ...parts]))
  console.log(file, Math.round(glb.length / 1024), 'KB →', Math.round((28 + json.length + at) / 1024), 'KB')
}
