/**
 * 将现有 public/data/ 的道具几何、贴图和音乐整理到 cocos-game/assets/bundles/
 * 用法：node tools/export_cocos_assets.mjs
 */
import fs from "node:fs";
import path from "node:path";

const SRC = path.resolve("public/data");
const OUT = path.resolve("cocos-game/assets/bundles");
const STAGE_OUT = path.join(OUT, "stage");
const MUSIC_OUT = path.join(OUT, "music");
const UI_OUT = path.join(OUT, "ui");

fs.mkdirSync(path.join(STAGE_OUT, "models"), { recursive: true });
fs.mkdirSync(path.join(STAGE_OUT, "textures"), { recursive: true });
fs.mkdirSync(MUSIC_OUT, { recursive: true });
fs.mkdirSync(UI_OUT, { recursive: true });

const pack = JSON.parse(fs.readFileSync(path.join(SRC, "props.json"), "utf8"));
const mesh = JSON.parse(fs.readFileSync(path.join(SRC, "mesh.json"), "utf8"));

function b64(s) {
  return Buffer.from(s, "base64");
}

function unsqueeze(m, p) {
  const nv = m.verts, ni = m.indices;
  const pos = new Float32Array(nv * 3);
  const norm = new Float32Array(nv * 3);
  const uv = new Float32Array(nv * 2);
  const idx = new Uint16Array(ni);

  const wide = (s, target, stride, offset, scale) => {
    const b = b64(s);
    let v = 0;
    for (let i = 0; i < nv; i++) {
      const u = b[i] | (b[nv + i] << 8);
      v += (u >> 1) ^ -(u & 1);
      target[i * stride + offset] = v * scale;
    }
  };
  const thin = (s, target, stride, offset) => {
    const b = b64(s);
    let v = 0;
    for (let i = 0; i < nv; i++) {
      const u = b[i];
      v += (u >> 1) ^ -(u & 1);
      target[i * stride + offset] = Math.max(-1, Math.min(1, (v * 4) / 127));
    }
  };

  wide(m.x, pos, 3, 0, 8 / 32767);
  wide(m.y, pos, 3, 1, 8 / 32767);
  wide(m.z, pos, 3, 2, 8 / 32767);
  wide(m.u, uv, 2, 0, 16 / 65535);
  wide(m.v, uv, 2, 1, 16 / 65535);
  thin(m.nx, norm, 3, 0);
  thin(m.ny, norm, 3, 1);
  thin(m.nz, norm, 3, 2);

  const tb = b64(m.tri);
  const seen = new Set();
  for (const t of p.types) {
    for (const [, , i0, n] of [t.l0, t.l1, t.l2]) {
      if (seen.has(i0)) continue;
      seen.add(i0);
      let top = 0;
      for (let i = i0; i < i0 + n; i++) {
        const v = top - (tb[i] | (tb[ni + i] << 8));
        idx[i] = v;
        if (v === top) top++;
      }
    }
  }
  return { pos, norm, uv, idx };
}

function buildGlb(name, positions, normals, uvs, indices) {
  const nv = positions.length / 3;
  const ni = indices.length;
  const minP = [Infinity, Infinity, Infinity];
  const maxP = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv; i++) {
    for (let k = 0; k < 3; k++) {
      const v = positions[i * 3 + k];
      if (v < minP[k]) minP[k] = v;
      if (v > maxP[k]) maxP[k] = v;
    }
  }

  const posBuf = Buffer.from(positions.buffer, positions.byteOffset, positions.byteLength);
  const normBuf = Buffer.from(normals.buffer, normals.byteOffset, normals.byteLength);
  const uvBuf = Buffer.from(uvs.buffer, uvs.byteOffset, uvs.byteLength);
  const idxBuf = Buffer.from(indices.buffer, indices.byteOffset, indices.byteLength);
  const pad4 = (n) => (4 - (n % 4)) % 4;

  const parts = [];
  let offset = 0;
  const push = (buf) => {
    const start = offset;
    parts.push(buf);
    offset += buf.length;
    const p = pad4(offset);
    if (p) {
      parts.push(Buffer.alloc(p));
      offset += p;
    }
    return { byteOffset: start, byteLength: buf.length };
  };

  const bvPos = push(posBuf);
  const bvNorm = push(normBuf);
  const bvUv = push(uvBuf);
  const bvIdx = push(idxBuf);
  const binChunk = Buffer.concat(parts);

  const gltf = {
    asset: { version: "2.0", generator: "miemie-export-cocos" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name, mesh: 0 }],
    meshes: [{
      name,
      primitives: [{
        attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
        indices: 3,
        mode: 4
      }]
    }],
    buffers: [{ byteLength: binChunk.length }],
    bufferViews: [
      { buffer: 0, ...bvPos, target: 34962 },
      { buffer: 0, ...bvNorm, target: 34962 },
      { buffer: 0, ...bvUv, target: 34962 },
      { buffer: 0, ...bvIdx, target: 34963 }
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: nv, type: "VEC3", min: minP, max: maxP },
      { bufferView: 1, componentType: 5126, count: nv, type: "VEC3" },
      { bufferView: 2, componentType: 5126, count: nv, type: "VEC2" },
      { bufferView: 3, componentType: 5123, count: ni, type: "SCALAR" }
    ]
  };

  let jsonBuf = Buffer.from(JSON.stringify(gltf), "utf8");
  const jp = pad4(jsonBuf.length);
  if (jp) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jp, 0x20)]);

  const totalLen = 12 + 8 + jsonBuf.length + 8 + binChunk.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);

  const jsonHdr = Buffer.alloc(8);
  jsonHdr.writeUInt32LE(jsonBuf.length, 0);
  jsonHdr.writeUInt32LE(0x4e4f534a, 4);

  const binHdr = Buffer.alloc(8);
  binHdr.writeUInt32LE(binChunk.length, 0);
  binHdr.writeUInt32LE(0x004e4942, 4);

  return Buffer.concat([header, jsonHdr, jsonBuf, binHdr, binChunk]);
}

const raw = unsqueeze(mesh, pack);
const metaList = {};
let totalGlbBytes = 0;

for (const t of pack.types) {
  const [vo, n, i0, ni] = t.l1;
  const [page, tx, ty, ts] = t.tex;
  const [pw, ph] = pack.pages[page];
  const positions = new Float32Array(n * 3);
  const normals = new Float32Array(n * 3);
  const uvs = new Float32Array(n * 2);
  const indices = new Uint16Array(ni);

  for (let i = 0; i < n; i++) {
    const srcV = vo + i;
    positions[i * 3] = raw.pos[srcV * 3] * t.q;
    positions[i * 3 + 1] = raw.pos[srcV * 3 + 1] * t.q;
    positions[i * 3 + 2] = raw.pos[srcV * 3 + 2] * t.q;

    const nx = raw.norm[srcV * 3], ny = raw.norm[srcV * 3 + 1], nz = raw.norm[srcV * 3 + 2];
    const nl = Math.hypot(nx, ny, nz) || 1;
    normals[i * 3] = nx / nl;
    normals[i * 3 + 1] = ny / nl;
    normals[i * 3 + 2] = nz / nl;

    const u0 = raw.uv[srcV * 2];
    const v0 = raw.uv[srcV * 2 + 1];
    uvs[i * 2] = (tx + u0 * ts) / pw;
    uvs[i * 2 + 1] = (ty + v0 * ts) / ph;
  }
  for (let i = 0; i < ni; i++) {
    indices[i] = raw.idx[i0 + i];
  }

  const glb = buildGlb(t.id, positions, normals, uvs, indices);
  fs.writeFileSync(path.join(STAGE_OUT, "models", `${t.id}.glb`), glb);
  totalGlbBytes += glb.length;
  metaList[t.id] = { half: t.half, page };
}

fs.writeFileSync(path.join(STAGE_OUT, "props_meta.json"), JSON.stringify(metaList, null, 2));

const copyFile = (from, to) => {
  if (fs.existsSync(from)) fs.copyFileSync(from, to);
};
for (let i = 0; i < 4; i++) {
  const wxTex = path.resolve("dist-wx/stage", `tex${i}.jpg`);
  const useWx = fs.existsSync(wxTex);
  copyFile(useWx ? wxTex : path.join(SRC, `tex${i}.webp`), path.join(STAGE_OUT, "textures", useWx ? `tex${i}.jpg` : `tex${i}.webp`));
}
for (const name of ["cloth", "snow", "brick", "slab", "wool"]) {
  const wxTex = path.resolve("dist-wx/stage", `${name}.jpg`);
  const useWx = fs.existsSync(wxTex);
  copyFile(useWx ? wxTex : path.join(SRC, `${name}.webp`), path.join(STAGE_OUT, "textures", useWx ? `${name}.jpg` : `${name}.webp`));
}
for (const name of ["m_title", "m_table", "m_yard", "m_street", "m_city", "m_finale"]) {
  const wxMp3 = path.resolve("dist-wx/music", `${name}.mp3`);
  copyFile(fs.existsSync(wxMp3) ? wxMp3 : path.join(SRC, `${name}.mp3`), path.join(MUSIC_OUT, `${name}.mp3`));
}
for (const name of ["ui_wool", "ui_art", "ui_emb", "ui_yarn", "icons", "logo"]) {
  const png = path.resolve("dist-wx/data", `${name}.png`);
  const jpg = path.resolve("dist-wx/data", `${name}.jpg`);
  const webp = path.join(SRC, `${name}.webp`);
  if (fs.existsSync(png)) copyFile(png, path.join(UI_OUT, `${name}.png`));
  else if (fs.existsSync(jpg)) copyFile(jpg, path.join(UI_OUT, `${name}.jpg`));
  else copyFile(webp, path.join(UI_OUT, `${name}.webp`));
}

console.log(`已导出 ${pack.types.length} 个道具 GLB，合计 ${(totalGlbBytes / 1048576).toFixed(2)} MB`);
