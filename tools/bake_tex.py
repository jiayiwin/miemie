# -*- coding: utf-8 -*-
"""重新烘贴图：成品网格（build/props/<id>.npz，坐标已重新展开）的每个像素，按三维位置和朝向回到原模型上取颜色。
只从外面看得见的地方取，里层没上色的死角、减面造成的花纹错位都不会带过来。结果写到 build/bake/<id>.png（512）。
python tools/bake_tex.py [npz目录] [id,id…]"""
import os, sys, io, json, struct, glob, time
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from concurrent.futures import ProcessPoolExecutor
SRC = sys.argv[1] if len(sys.argv) > 1 else 'build/props'; OUT = 'build/bake'; S = 1024; F = 512

def glb_image(p):
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); off = 20 + n + 8
    m = j['materials'][0]['pbrMetallicRoughness'].get('baseColorTexture', {'index': 0}); t = j['textures'][m['index']]; s = t.get('source')
    if s is None: s = next(iter(t['extensions'].values()))['source']
    v = j['bufferViews'][j['images'][s]['bufferView']]; o = off + v.get('byteOffset', 0); return Image.open(io.BytesIO(b[o:o + v['byteLength']])).convert('RGB')
def cover(uv, I, S, eps):
    """逐三角形填像素，产出 (y, x, 三角形号, 重心坐标)"""
    Y, X, T, W = [], [], [], []; q = uv * S - .5
    for t, (a, b, c) in enumerate(I):
        p = q[[a, b, c]]; x0, y0 = np.maximum(np.ceil(p.min(0) - eps), 0).astype(int); x1, y1 = np.minimum(np.floor(p.max(0) + eps), S - 1).astype(int)
        if x1 < x0 or y1 < y0: continue
        e1, e2 = p[1] - p[0], p[2] - p[0]; d = e1[0] * e2[1] - e2[0] * e1[1]
        if abs(d) < 1e-9: continue
        xs = np.arange(x0, x1 + 1) - p[0, 0]; ys = (np.arange(y0, y1 + 1) - p[0, 1])[:, None]; w1 = (xs * e2[1] - e2[0] * ys) / d; w2 = (e1[0] * ys - xs * e1[1]) / d
        # 按像素距离放宽：岛边缘的半个像素也算
        h = lambda i, j: eps * np.linalg.norm(p[i] - p[j]) / abs(d); k = (w1 >= -h(0, 2)) & (w2 >= -h(0, 1)) & (1 - w1 - w2 >= -h(1, 2))
        if not k.any(): continue
        yy, xx = np.nonzero(k); Y.append(yy + y0); X.append(xx + x0); T.append(np.full(len(yy), t)); a1, a2 = w1[k], w2[k]; W.append(np.stack([1 - a1 - a2, a1, a2], 1))
    return np.concatenate(Y), np.concatenate(X), np.concatenate(T), np.concatenate(W).astype(np.float32)
def pad(a, m):
    i = nd.distance_transform_edt(~m, return_distances=False, return_indices=True); return a[i[0], i[1]]
def box(a, m, f):
    """只对有效像素求平均，缩小 f 倍"""
    if f == 1: return a, m
    H = a.shape[0] // f; w = m.reshape(H, f, H, f).sum((1, 3)).astype(np.float32); c = (a * m[..., None]).reshape(H, f, H, f, 3).sum((1, 3)) / np.maximum(w, 1e-6)[..., None]; return c, w > 0
def bilinear(img, u, v):
    H, W = img.shape[:2]; x = np.clip(u * W - .5, 0, W - 1.001); y = np.clip(v * H - .5, 0, H - 1.001); x0 = x.astype(int); y0 = y.astype(int); fx = (x - x0)[:, None]; fy = (y - y0)[:, None]
    return (img[y0, x0] * (1 - fx) + img[y0, x0 + 1] * fx) * (1 - fy) + (img[y0 + 1, x0] * (1 - fx) + img[y0 + 1, x0 + 1] * fx) * fy
def one(k):
    t0 = time.time(); s = np.load(f'{SRC}_src/{k}.npz'); d = np.load(f'{SRC}/{k}.npz'); P, U = s['P'], s['U']; ext = float((P.max(0) - P.min(0)).max()); T = P.reshape(-1, 3, 3); UT = U.reshape(-1, 3, 2); n = len(T)
    e1, e2 = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]; fn = np.cross(e1, e2); a3 = np.linalg.norm(fn, axis=1); un = fn / np.maximum(a3, 1e-20)[:, None]; a2 = np.abs(np.cross(UT[:, 1] - UT[:, 0], UT[:, 2] - UT[:, 0]))
    # 原贴图：岛外先填满，再按两边的像素密度缩到合适大小
    im = np.asarray(glb_image(f'assets-src/ai/glb/{k}_1.glb')).astype(np.float32) / 255; W = im.shape[0]; I0 = np.arange(n * 3).reshape(-1, 3); y, x, _, _ = cover(U, I0, W, -.35); m = np.zeros((W, W), bool); m[y, x] = True
    PF, NF, UF, IF = d['P'], d['N'], d['U'], d['I'].reshape(-1, 3); IF = IF[:int(d['nf'])] if 'nf' in d.files else IF; q = PF[IF]; b3 = np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1).sum(); uq = UF[IF]; b2 = np.abs(np.cross(uq[:, 1] - uq[:, 0], uq[:, 2] - uq[:, 0])).sum()
    ds, dt = W * np.sqrt(a2.sum() / a3.sum()), S * np.sqrt(b2 / b3); f = 1
    while f < 4 and ds / (f * 2) > dt * .8: f *= 2
    c, mm = box(im, m, f); img = pad(c, mm)
    # 原模型表面的密采样，去掉看不见的
    g = np.random.default_rng(3); N0 = 420000; cnt = np.maximum(3, np.ceil(a3 / a3.sum() * N0)).astype(int); t = np.repeat(np.arange(n), cnt); r1 = np.sqrt(g.random(len(t)))[:, None]; r2 = g.random(len(t))[:, None]; SP = (1 - r1) * T[t, 0] + r1 * (1 - r2) * T[t, 1] + r1 * r2 * T[t, 2]; SN = un[t]
    kn = .06; vt = cKDTree(np.hstack([s['VP'] / ext, s['VN'] * kn])); dv, iv = vt.query(np.hstack([SP / ext, SN * kn]), k=3, workers=1); vis = s['VV'][iv].min(1); ok = vis > .035
    if ok.mean() < .2: ok[:] = True
    SP, SN, t = SP[ok], SN[ok], t[ok]; tree = cKDTree(np.hstack([SP / ext, SN * kn]))
    # 成品的每个像素
    y, x, tf, w = cover(UF, IF, S, .75); order = np.argsort(-np.abs(w - np.clip(w, 0, 1)).sum(1), kind='stable'); y, x, tf, w = y[order], x[order], tf[order], w[order]  # 正中的像素后写，盖掉外扩的
    ids = np.full((S, S), -1, np.int64); ids[y, x] = np.arange(len(y)); mf = ids >= 0; sel = ids[mf]; tf, w = tf[sel], np.clip(w[sel], 0, 1); w /= w.sum(1, keepdims=True)
    p = (PF[IF[tf]] * w[..., None]).sum(1); nn = (NF[IF[tf]] * w[..., None]).sum(1); nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
    dd, i = tree.query(np.hstack([p / ext, nn * kn]), k=1, workers=1); st = t[i]
    # 投到那个三角形的平面上，夹住重心坐标，取准确的贴图坐标；离得远的直接用采样点自己的
    A, E1, E2 = T[st, 0], e1[st], e2[st]; v = p - A; d11, d12, d22 = (E1 * E1).sum(1), (E1 * E2).sum(1), (E2 * E2).sum(1); vp1, vp2 = (v * E1).sum(1), (v * E2).sum(1); den = np.maximum(d11 * d22 - d12 * d12, 1e-20); b1 = (d22 * vp1 - d12 * vp2) / den; b2_ = (d11 * vp2 - d12 * vp1) / den
    far = np.linalg.norm(p - SP[i], axis=1) / ext > .012; v = SP[i] - A; sp1, sp2 = (v * E1).sum(1), (v * E2).sum(1); b1 = np.where(far, (d22 * sp1 - d12 * sp2) / den, b1); b2_ = np.where(far, (d11 * sp2 - d12 * sp1) / den, b2_)
    b1, b2_ = np.clip(b1, 0, 1), np.clip(b2_, 0, 1); z = np.maximum(b1 + b2_, 1); b1, b2_ = b1 / z, b2_ / z; uv = UT[st, 0] * (1 - b1 - b2_)[:, None] + UT[st, 1] * b1[:, None] + UT[st, 2] * b2_[:, None]
    out = np.zeros((S, S, 3), np.float32); out[mf] = bilinear(img, uv[:, 0], uv[:, 1]); c, mm = box(out, mf, S // F); c = pad(c, mm); os.makedirs(OUT, exist_ok=True); Image.fromarray(np.clip(c * 255 + .5, 0, 255).astype(np.uint8)).save(f'{OUT}/{k}.png')
    return k, round(float(mf.mean()), 2), f, round(float(far.mean()), 3), round(float(1 - ok.mean()), 3), round(time.time() - t0, 1)
if __name__ == '__main__':
    ks = sys.argv[2].split(',') if len(sys.argv) > 2 else [os.path.basename(f)[:-4] for f in sorted(glob.glob(SRC + '_src/*.npz'))]; t0 = time.time()
    with ProcessPoolExecutor(min(14, len(ks))) as ex:
        for r in ex.map(one, ks): print('BAKE', *r, flush=True)
    print('共', len(ks), '个', round(time.time() - t0), '秒')
