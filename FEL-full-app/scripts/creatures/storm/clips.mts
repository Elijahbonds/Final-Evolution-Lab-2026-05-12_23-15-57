// Put a body's clips, made anew, into a file that is finished but for them (the phone's): its shape, its map and its bones stay byte for byte what they were.
//   npx tsx scripts/creatures/storm/clips.mts <file with the new clips.glb> <finished.glb> <out.glb>
import { NodeIO } from '@gltf-transform/core';
import { EXTTextureWebP, KHRTextureBasisu } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
const [from, to, out] = process.argv.slice(2), io = new NodeIO().registerExtensions([KHRTextureBasisu, EXTTextureWebP]), A = await io.read(from), B = await io.read(to), buf = B.getRoot().listBuffers()[0];
for (const a of B.getRoot().listAnimations()) { for (const c of a.listChannels()) c.dispose(); for (const s of a.listSamplers()) s.dispose(); a.dispose(); }
await B.transform(prune({ keepAttributes: true, keepLeaves: true, keepSolidTextures: true }));   // the old keys go with them
const node = new Map(B.getRoot().listNodes().map((n) => [n.getName(), n])), was = new Map<unknown, ReturnType<typeof B.createAccessor>>();
const copy = (a: NonNullable<ReturnType<ReturnType<typeof A.createAnimationSampler>['getInput']>>) => { let b = was.get(a); if (!b) { b = B.createAccessor(a.getName()).setType(a.getType()).setNormalized(a.getNormalized()).setArray(a.getArray()!.slice()).setBuffer(buf); was.set(a, b); } return b; };
for (const a of A.getRoot().listAnimations()) {
  const b = B.createAnimation(a.getName());
  for (const c of a.listChannels()) { const s = c.getSampler()!, n = node.get(c.getTargetNode()!.getName()); if (!n) throw new Error(`no bone ${c.getTargetNode()!.getName()}`); const t = B.createAnimationSampler().setInput(copy(s.getInput()!)).setOutput(copy(s.getOutput()!)).setInterpolation(s.getInterpolation()); b.addSampler(t).addChannel(B.createAnimationChannel().setTargetNode(n).setTargetPath(c.getTargetPath()!).setSampler(t)); }
}
await io.write(out, B); console.log(out, B.getRoot().listAnimations().length, 'clips');
