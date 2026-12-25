// Packs the GLBs that build_villagers.py writes: quantized, meshopt-compressed
// geometry (about a third of the size). Usage, from any folder where
//   npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
// has been run:  node pack.mjs <in folder> <out folder>
import { readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(join(process.cwd(), 'x.js'));
const load = (name) => import(pathToFileURL(require.resolve(name)).href);
const { NodeIO } = await load('@gltf-transform/core');
const { ALL_EXTENSIONS } = await load('@gltf-transform/extensions');
const { dedup, meshopt, prune, weld } = await load('@gltf-transform/functions');
const { MeshoptEncoder } = await load('meshoptimizer');
await MeshoptEncoder.ready;

const [from, to] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
for (const file of readdirSync(from).filter((f) => f.endsWith('.glb'))) {
  const doc = await io.read(join(from, file));
  await doc.transform(dedup(), weld(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(join(to, file), doc);
  console.log(file, Math.round(statSync(join(from, file)).size / 1024), '->', Math.round(statSync(join(to, file)).size / 1024), 'KB');
}
