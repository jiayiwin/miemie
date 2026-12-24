import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const heroJson = JSON.parse(fs.readFileSync('public/data/hero.json', 'utf8'));
const bin = Buffer.from(heroJson.mesh, 'base64');
if (bin.readUInt32LE(0) !== 0x4f524548) {
  throw new Error('hero.json mesh header mismatch');
}

const n = heroJson.nv;
const ni = heroJson.ni;
let o = 16;
const q = new Int16Array(bin.buffer, bin.byteOffset + o, n * 3);
o += n * 6;
o += (4 - (o % 4)) % 4;
const norRaw = new Int8Array(bin.buffer, bin.byteOffset + o, n * 4);
o += n * 4;
const uvRaw = new Uint16Array(bin.buffer, bin.byteOffset + o, n * 2);
o += n * 4;
// skip aW
o += n * 4;
const idxRaw = new Uint16Array(bin.buffer, bin.byteOffset + o, ni);

const pos = new Float32Array(n * 3);
const nor = new Float32Array(n * 3);
const uv = new Float32Array(n * 2);
let minX = Infinity, minY = Infinity, minZ = Infinity;
let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

for (let i = 0; i < n; i++) {
  const x = q[i * 3] / 16384;
  const y = q[i * 3 + 1] / 16384;
  const z = q[i * 3 + 2] / 16384;
  pos[i * 3] = x;
  pos[i * 3 + 1] = y;
  pos[i * 3 + 2] = z;
  if (x < minX) minX = x; if (x > maxX) maxX = x;
  if (y < minY) minY = y; if (y > maxY) maxY = y;
  if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;

  let nx = norRaw[i * 4] / 127;
  let ny = norRaw[i * 4 + 1] / 127;
  let nz = norRaw[i * 4 + 2] / 127;
  const nl = Math.hypot(nx, ny, nz) || 1;
  nor[i * 3] = nx / nl;
  nor[i * 3 + 1] = ny / nl;
  nor[i * 3 + 2] = nz / nl;

  uv[i * 2] = uvRaw[i * 2] / 65535;
  uv[i * 2 + 1] = uvRaw[i * 2 + 1] / 65535;
}

const idx = new Uint16Array(idxRaw);

function pad4(buf) {
  const rem = buf.length % 4;
  return rem === 0 ? buf : Buffer.concat([buf, Buffer.alloc(4 - rem)]);
}

const bPos = Buffer.from(pos.buffer, pos.byteOffset, pos.byteLength);
const bNor = Buffer.from(nor.buffer, nor.byteOffset, nor.byteLength);
const bUv = Buffer.from(uv.buffer, uv.byteOffset, uv.byteLength);
const bIdx = pad4(Buffer.from(idx.buffer, idx.byteOffset, idx.byteLength));

const offPos = 0;
const offNor = offPos + bPos.length;
const offUv = offNor + bNor.length;
const offIdx = offUv + bUv.length;
const binChunk = pad4(Buffer.concat([bPos, bNor, bUv, bIdx]));

const gltf = {
  asset: { version: '2.0', generator: 'miemie-hero-export' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0, name: 'hero' }],
  meshes: [{
    name: 'hero',
    primitives: [{
      attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
      indices: 3,
      mode: 4,
    }],
  }],
  buffers: [{ byteLength: binChunk.length }],
  bufferViews: [
    { buffer: 0, byteOffset: offPos, byteLength: bPos.length, target: 34962 },
    { buffer: 0, byteOffset: offNor, byteLength: bNor.length, target: 34962 },
    { buffer: 0, byteOffset: offUv, byteLength: bUv.length, target: 34962 },
    { buffer: 0, byteOffset: offIdx, byteLength: idx.byteLength, target: 34963 },
  ],
  accessors: [
    { bufferView: 0, componentType: 5126, count: n, type: 'VEC3', min: [minX, minY, minZ], max: [maxX, maxY, maxZ] },
    { bufferView: 1, componentType: 5126, count: n, type: 'VEC3' },
    { bufferView: 2, componentType: 5126, count: n, type: 'VEC2' },
    { bufferView: 3, componentType: 5123, count: ni, type: 'SCALAR' },
  ],
};

let jsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8');
while (jsonBuf.length % 4 !== 0) jsonBuf = Buffer.concat([jsonBuf, Buffer.from(' ')]);

const totalLen = 12 + 8 + jsonBuf.length + 8 + binChunk.length;
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(totalLen, 8);

const jHdr = Buffer.alloc(8);
jHdr.writeUInt32LE(jsonBuf.length, 0);
jHdr.writeUInt32LE(0x4e4f534a, 4);

const bHdr = Buffer.alloc(8);
bHdr.writeUInt32LE(binChunk.length, 0);
bHdr.writeUInt32LE(0x004e4942, 4);

const outGlb = 'cocos-game/assets/bundles/stage/models/hero.glb';
fs.writeFileSync(outGlb, Buffer.concat([header, jHdr, jsonBuf, bHdr, binChunk]));

// 转换主角贴图 hero.webp -> hero.jpg (1024px)
const outTex = 'cocos-game/assets/bundles/stage/textures/hero.jpg';
spawnSync('ffmpeg', ['-y', '-i', 'public/data/hero.webp', '-vf', 'scale=min(1024\\,iw):-2', '-q:v', '6', outTex], { stdio: 'inherit' });

console.log('Exported hero:', outGlb, (fs.statSync(outGlb).size / 1024).toFixed(1), 'KB,', outTex, (fs.statSync(outTex).size / 1024).toFixed(1), 'KB');
