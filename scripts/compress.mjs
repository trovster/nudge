// node scripts/compress.mjs <name>: concepts/<name>/<name>.raw.glb, as Blender exports it -> public/assets/models/<name>.glb
import { statSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const name = process.argv[2]
const from = `concepts/${name}/${name}.raw.glb`, to = `public/assets/models/${name}.glb`
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(from)
// the game finds bones, pieces and extra vertex attributes by name: keep them all
await doc.transform(dedup(), prune({ keepLeaves: true, keepAttributes: true }), weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 14 }))
await io.write(to, doc)
const mb = (f) => (statSync(f).size / 1048576).toFixed(2)
console.log(`${to}: ${mb(from)} MB -> ${mb(to)} MB`)
