"""把 props 几何包重排、量化、存成差分：build/props_v1.bin → public/data/mesh.json
顶点按显卡缓存友好的顺序重排（Tipsify），画得更快；相邻的数差得少，网页传输时一压就小。读法见 src/render/assets.ts 的 unsqueeze。
写成 JSON 是因为有的托管站只把网页常见的格式发给访客，.bin 会被当成下载件拦下。"""
import sys, json, struct, time, base64
import numpy as np
from concurrent.futures import ProcessPoolExecutor
SRC, OUT, META = 'build/props_v1.bin', (sys.argv[1] if len(sys.argv) > 1 else 'public/data/mesh.json'), (sys.argv[2] if len(sys.argv) > 2 else 'public/data/props.json')
CACHE = 16

def tipsify(I, n):
    """I: (m,3) 三角形；返回重排后的三角形"""
    m = len(I); T = I.tolist(); adj = [[] for _ in range(n)]
    for t, (a, b, c) in enumerate(T): adj[a].append(t); adj[b].append(t); adj[c].append(t)
    live = [len(a) for a in adj]; stamp = [0] * n; done = bytearray(m); dead = []; out = []; s = CACHE + 1; cur = 0; f = T[0][0] if m else -1
    while f >= 0:
        cand = []
        for t in adj[f]:
            if done[t]: continue
            done[t] = 1; tri = T[t]; k = tri.index(f); out.append((tri[k], tri[(k + 1) % 3], tri[(k + 2) % 3]))
            for v in tri:
                dead.append(v); cand.append(v); live[v] -= 1
                if s - stamp[v] > CACHE: stamp[v] = s; s += 1
        best, bp = -1, -1
        for v in cand:
            if live[v] > 0:
                p = s - stamp[v] if s - stamp[v] + 2 * live[v] <= CACHE else 0
                if p > bp: bp, best = p, v
        if best < 0:
            while dead:
                v = dead.pop()
                if live[v] > 0: best = v; break
            while best < 0 and cur < n:
                if live[cur] > 0: best = cur
                cur += 1
        f = best
    return np.array(out, np.int64)

def acmr(I, size=24):
    """平均每个三角形要算几个顶点（先进先出缓存 24 格）"""
    c, miss = {}, 0
    for k, v in enumerate(I.ravel().tolist()):
        if miss - c.get(v, -10**9) >= size: c[v] = miss; miss += 1
    return miss, len(I)

def one(a):
    V, I = a; before = acmr(I); J = tipsify(I, len(V)); assert len(J) == len(I)
    _, first = np.unique(J.ravel(), return_index=True); order = J.ravel()[np.sort(first)]; rest = np.setdiff1d(np.arange(len(V)), order); order = np.concatenate([order, rest])
    remap = np.empty(len(V), np.int64); remap[order] = np.arange(len(V)); K = remap[J]
    return V[order], K, before, acmr(K)

def dump(path, head, fields):
    """一行一个字段：说明和数量直接写，成片的数写成 base64"""
    L = [f'{json.dumps(k)}:{json.dumps(v, ensure_ascii=False)}' for k, v in head.items()] + [f'{json.dumps(k)}:"{base64.b64encode(v).decode()}"' for k, v in fields.items()]
    s = '{' + ',\n'.join(L) + '}\n'; open(path, 'w', encoding='utf-8', newline='\n').write(s); return len(s)

zz = lambda d: ((d.astype(np.int32) << 1) ^ (d.astype(np.int32) >> 31)).astype(np.uint16)
lohi = lambda u: (u & 255).astype(np.uint8).tobytes() + (u >> 8).astype(np.uint8).tobytes()

ABOUT = '《羊气冲天》全部物件的三维模型，三级精细度排在一起；每种物件用哪一段，见 props.json。每个字段按顶点顺序存“和上一个数差多少”（正负交错编码），两字节的先放全部低字节再放全部高字节，最后写成 base64。x y z 位置，u v 贴图坐标，nx ny nz 法线，ao 遮蔽，tri 三角形。还原方法见 src/render/assets.ts 的 unsqueeze。'
mesh_head = lambda nt, nv, ni: dict(about=ABOUT, types=nt, verts=nv, indices=ni)
PABOUT = '《羊气冲天》烟花用的点云：每种物件在表面取 1024 个点，零点时烟花就炸成它的样子。每个点 6 个字节：x y z 位置，r g b 颜色；按 props.json 里的物件顺序排，写成 base64。'

def main():
    b = open(SRC, 'rb').read(); mg, nv, ni, nt = struct.unpack('<4I', b[:16]); assert mg == 0x59414e47
    V = np.frombuffer(b, np.uint8, nv * 16, 16).reshape(nv, 16).copy(); I = np.frombuffer(b, np.uint16, ni, 16 + nv * 16).astype(np.int64).copy(); meta = json.load(open(META, encoding='utf-8'))
    parts = sorted({tuple(m[k]) for m in meta['types'] for k in ('l0', 'l1', 'l2')}); assert sum(p[1] for p in parts) == nv and sum(p[3] for p in parts) == ni
    t = time.time()
    with ProcessPoolExecutor(8) as ex: R = list(ex.map(one, [(V[v:v + n], I[i:i + k].reshape(-1, 3)) for v, n, i, k in parts], chunksize=8))
    hw = np.empty(ni, np.int64); A = B = C = 0
    for (v, n, i, k), (W, K, x, y) in zip(parts, R):
        V[v:v + n] = W; r = K.ravel(); m = np.maximum.accumulate(np.concatenate([[-1], r[:-1]])) + 1; hw[i:i + k] = m - r; A += x[0]; B += y[0]; C += x[1]
    assert hw.min() >= 0
    s = V.view(np.int16).reshape(nv, 8).astype(np.int32); u = V.view(np.uint16).reshape(nv, 8).astype(np.int32); q = V.view(np.int8).reshape(nv, 16).astype(np.int32)
    d = lambda a: np.diff(a, prepend=0); out = {}
    for c, k in enumerate('xyz'): out[k] = lohi(zz(d(np.clip(np.round(s[:, c] / 8), -4095, 4095).astype(np.int32))))        # 位置 13 位
    for c, k in ((6, 'u'), (7, 'v')): out[k] = lohi(zz(d(np.clip(np.round(u[:, c] / 16), 0, 4095).astype(np.int32))))     # 贴图坐标 12 位
    for c, k in ((8, 'nx'), (9, 'ny'), (10, 'nz')): out[k] = zz(d(np.clip(np.round(q[:, c] / 4), -31, 31).astype(np.int32))).astype(np.uint8).tobytes()  # 法线 6 位
    out['ao'] = zz(d(np.clip(np.round(q[:, 11] / 4), 0, 31).astype(np.int32))).astype(np.uint8).tobytes()           # 遮蔽 5 位
    out['tri'] = lohi(hw.astype(np.uint16))
    size = dump(OUT, mesh_head(nt, nv, ni), out)
    print(f'顶点 {nv} 三角 {ni // 3}  {len(b) / 1e6:.2f} MB → {size / 1e6:.2f} MB  每三角顶点计算 {A / C:.2f} → {B / C:.2f}  {time.time() - t:.0f}s')
if __name__ == '__main__': main()
