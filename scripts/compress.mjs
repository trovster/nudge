// node scripts/compress.mjs <name>: concepts/<name>/<name>.raw.glb, as Blender exports it -> public/assets/models/<name>.glb
import { execFileSync } from 'node:child_process'
import { statSync } from 'node:fs'
import { Logger, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const name = process.argv[2]
const from = `concepts/${name}/${name}.raw.glb`, to = `public/assets/models/${name}.glb`
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = (await io.read(from)).setLogger(new Logger(Logger.Verbosity.ERROR))
// the game finds bones, pieces and extra vertex attributes by name: keep them all
await doc.transform(dedup(), prune({ keepLeaves: true, keepAttributes: true }), weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 14 }))
// A phone holds every texture uncompressed: 5.6 MB for 1024 px. A plain colour doesn't need that, and bumps and shine look the same at half size.
if (name === 'house') for (const texture of doc.getRoot().listTextures()) {
  const image = texture.getImage(), magick = (...args) => execFileSync('magick', ['webp:-', ...args], { input: image, maxBuffer: 1e8 })
  const spread = Number(magick('-format', '%[fx:standard_deviation]', 'info:')), [width] = texture.getSize()
  const size = spread < 0.0062 ? 16 : /_(n|mr)$/.test(texture.getName()) ? width / 2 : width
  if (size < width) texture.setImage(new Uint8Array(magick('-resize', `${size}x${size}`, '-quality', '82', 'webp:-')))
}
await io.write(to, doc)
const mb = (f) => (statSync(f).size / 1048576).toFixed(2)
const memory = doc.getRoot().listTextures().reduce((all, t) => all + t.getSize()[0] * t.getSize()[1] * 4 * 4 / 3, 0)
console.log(`${(memory / 1048576).toFixed(0)} MB of textures in memory`)
console.log(`${to}: ${mb(from)} MB -> ${mb(to)} MB`)
