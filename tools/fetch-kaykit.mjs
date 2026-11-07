// Only the author's free assets, pinned to reproducible official commits.
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dest = path.join(root, 'prototype/assets/kaykit');
const packs = [
 ['adventurers','KayKit-Character-Pack-Adventures-1.0','672074b73ba276876a19e8816ecdc5241817ab47','kaykit_character_pack_adventures','Mage.glb','mage_texture.png','Knight.glb','Rogue.glb'],
 ['skeletons','KayKit-Character-Pack-Skeletons-1.0','15b62b9bad122f72926c10fb14d622c73819fa54','kaykit_character_pack_skeletons','Skeleton_Warrior.glb','skeleton_texture.png']
];
const files = [];
for (const [name,repo,commit,addon,...assets] of packs) {
 await mkdir(path.join(dest,name),{recursive:true});
 for (const [source,filename] of [['LICENSE.txt','LICENSE.txt'], ...assets.map(f=>[`addons/${addon}/Characters/gltf/${f}`,f])]) {
  const url=`https://raw.githubusercontent.com/KayKit-Game-Assets/${repo}/${commit}/${source}`;
  const response=await fetch(url,{signal:AbortSignal.timeout(60000)});
  if (!response.ok) throw Error(`${response.status} ${url}`);
  const data=Buffer.from(await response.arrayBuffer());
  if(filename.endsWith('.glb') && data.subarray(0,4).toString()!=='glTF') throw Error('Invalid GLB');
  if(filename==='LICENSE.txt' && !data.toString().includes('CC0')) throw Error('CC0 license missing');
  const target=path.join(dest,name,filename); await writeFile(target,data);
  files.push({file:path.relative(root,target).replaceAll('\\','/'),url,commit,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),costUSD:0});
  console.log(`${name}/${filename}: ${data.length} bytes`);
 }
}
await writeFile(path.join(dest,'provenance.json'),JSON.stringify({author:'Kay Lousberg',license:'CC0',packVersion:'official GitHub free 1.0',files},null,2));
