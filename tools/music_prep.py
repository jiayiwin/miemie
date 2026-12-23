# -*- coding: utf-8 -*-
"""音乐分析、选段、剪辑、导出一条龙。
  python tools/music_prep.py analyze   逐首测速度/拍点/小节线/调性/响度/首尾，并列出最像的循环点
  python tools/music_prep.py build     按 PLAN 剪辑、统一响度，导出 public/data/m_*.mp3 和 src/audio/tracks.ts
  python tools/music_prep.py check     解回 mp3 复核：响度、真峰值、循环接缝、终曲时间点
不带参数 = 三步都做；build 后面可以点名只重做几首，如 build finale check。只依赖 numpy / scipy / ffmpeg。"""
import json, os, subprocess, sys, wave
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from scipy.ndimage import maximum_filter1d, median_filter
from scipy.signal import butter, fftconvolve, istft, lfilter, resample_poly, sosfiltfilt, stft

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT, LOG = os.path.join(ROOT, 'assets-src', 'music'), os.path.join(ROOT, 'public', 'data'), os.path.join(ROOT, 'logs')
SR = 48000
NAMES = ['title1_1', 'title1_2', 'main1_1', 'main1_2', 'big1_1', 'big1_2', 'epic1_1', 'epic1_2', 'finale1_1', 'finale1_2', 'finale1_3']
PC = 'C Db D Eb E F Gb G Ab A Bb B'.split()
bpm_of = lambda n: 80 if n.startswith('title') else 120

# ───────────────────────── 读写与响度 ─────────────────────────
def load(p):
    w = wave.open(p); n, ch, sw, sr = w.getnframes(), w.getnchannels(), w.getsampwidth(), w.getframerate(); b = w.readframes(n)
    assert sw == 2 and sr == SR, (p, sw, sr)
    return np.frombuffer(b, '<i2').astype(np.float64).reshape(-1, ch) / 32768
def ffread(p):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(r, '<f4').astype(np.float64).reshape(-1, 2)
db = lambda v: 20 * np.log10(np.maximum(v, 1e-12))
def kweight(x):  # BS.1770，48k 系数
    y = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], x, axis=0)
    return lfilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621], y, axis=0)
def lufs_blocks(x, win=0.4, hop=0.1):
    e = np.cumsum(np.vstack([np.zeros(x.shape[1]), kweight(x) ** 2]), axis=0); w, h = int(win * SR), int(hop * SR)
    i = np.arange(0, max(1, len(x) - w), h); return ((e[np.minimum(i + w, len(x))] - e[i]) / w).sum(1)
def lufs(x):  # 积分响度，双门限
    z = lufs_blocks(x); L = -0.691 + 10 * np.log10(z + 1e-12); z = z[L > -70]
    if len(z) == 0: return -99.0
    g = -0.691 + 10 * np.log10(z.mean()) - 10; z2 = z[-0.691 + 10 * np.log10(z + 1e-12) > g]; return float(-0.691 + 10 * np.log10(z2.mean()))
def lra(x):
    L = -0.691 + 10 * np.log10(lufs_blocks(x, 3.0, 1.0) + 1e-12); L = L[L > -70]; L = L[L > 10 * np.log10(np.mean(10 ** (L / 10))) - 20]; return float(np.percentile(L, 95) - np.percentile(L, 10))
def true_peak(x): return float(db(max(np.abs(resample_poly(x[i:i + SR * 10 + 64], 4, 1, axis=0)).max() for i in range(0, len(x), SR * 10))))
def limit(x, ceil_db):
    """前视限幅：按 4 倍过采样的包络算增益，5ms 汉宁平滑，不留拐角"""
    c = 10 ** (ceil_db / 20); pk = np.abs(resample_poly(x, 4, 1, axis=0)).max(1); pk = pk[:len(pk) // 4 * 4].reshape(-1, 4).max(1); pk = np.pad(pk, (0, max(0, len(x) - len(pk))))[:len(x)]
    if pk.max() <= c: return x, 0.0
    w = int(0.005 * SR) | 1; g = np.minimum(1, c / np.maximum(maximum_filter1d(pk, w), 1e-9)); h = np.hanning(w); g = np.convolve(np.pad(g, w // 2, mode='edge'), h / h.sum(), 'valid')
    return x * g[:, None], float(db(g.min()))

# ───────────────────────── 节拍与小节 ─────────────────────────
def flux(m, hop=240, nfft=1024):
    f, t, Z = stft(m, SR, nperseg=nfft, noverlap=nfft - hop, boundary=None); S = np.abs(Z) * nfft
    mel, imel = lambda f: 2595 * np.log10(1 + f / 700), lambda m: 700 * (10 ** (m / 2595) - 1); ed = imel(np.linspace(mel(40), mel(16000), 42))
    W = np.array([np.clip(np.minimum((f - a) / (b - a), (c - f) / (c - b)), 0, None) for a, b, c in zip(ed, ed[1:], ed[2:])])
    M = np.log1p(10 * (W @ S)); d = np.zeros(M.shape[1]); d[1:-1] = np.maximum(0, M[:, 2:] - M[:, :-2]).sum(0)
    d = np.maximum(0, d - np.convolve(d, np.ones(61) / 61, 'same')); return d, t
def transient(m, t, w=0.05):
    """t±w 内高频能量跳变最陡处（1ms 精度，已用合成噪声击校准 +2ms）"""
    a = max(0, int((t - w - 0.05) * SR)); s = m[a:int((t + w + 0.08) * SR)]
    y = sosfiltfilt(butter(4, 2000, 'highpass', fs=SR, output='sos'), s); h = SR // 1000; n = len(y) // h; e = np.sqrt((y[:n * h].reshape(n, h) ** 2).mean(1) + 1e-12)
    c = np.concatenate([[0], np.cumsum(e)]); k = 12; i = np.arange(k, n - k); r = (c[i + k] - c[i]) / (c[i] - c[i - k] + 1e-4)
    q = np.abs(a / SR + i / 1000 - t) <= w
    if not q.any(): return t, 0.0
    i, r = i[q], r[q]; j = int(np.argmax(r)); return a / SR + i[j] / 1000 + 0.002, float(r[j])
def beats(m, bpm0):
    """速度精扫 0.01 BPM；相位先由谱通量定到 8 分音符，再用瞬态法取中位数到 1ms；最后判正拍和小节第一拍"""
    d, t = flux(m); best = max(((abs(np.sum(d * np.exp(-1j * 2 * np.pi * b / 30 * t))), b) for b in np.arange(bpm0 - 0.6, bpm0 + 0.601, 0.01)))
    bpm = round(best[1], 2); P = 60 / bpm; w = 2 * np.pi / (P / 2); c = np.sum(d * np.exp(-1j * w * t)); ph = (-np.angle(c) / w + 0.0076) % (P / 2)
    seg = [(-np.angle(np.sum(d[k] * np.exp(-1j * w * t[k]))) / w + 0.0076) % (P / 2) for k in ((t >= s) & (t < s + 12) for s in np.arange(0, t[-1] - 12, 12))]
    drift = max(abs((s - ph + P / 4) % (P / 2) - P / 4) for s in seg)
    # 正拍还是反拍：宽带起音谁更强
    at = lambda p, per: np.mean([d[max(0, i - 2):i + 4].max() for i in np.searchsorted(t, np.arange(p, t[-1] - 0.2, per))]); ph = max((ph, ph + P / 2), key=lambda p: at(p, P))
    v = [transient(m, k, 0.03) for k in np.arange(ph, len(m) / SR - 1, P)]; v = np.array([(a - k * 1.0, r) for (a, r), k in zip(v, np.arange(ph, len(m) / SR - 1, P))]); ph += float(np.median(v[v[:, 1] > 2.5, 0])) if (v[:, 1] > 2.5).sum() > 8 else 0
    # 第一拍：和声变化 + 低频重音
    f, tt, Z = stft(resample_poly(m, 1, 4), SR // 4, nperseg=4096, noverlap=4096 - 120, boundary='zeros'); S = np.abs(Z); C = np.zeros((12, S.shape[1]))
    for i, q in enumerate(f):
        if 110 < q < 2000: C[int(round(69 + 12 * np.log2(q / 440))) % 12] += S[i]
    lo = (sosfiltfilt(butter(4, 130, 'lowpass', fs=SR, output='sos'), m)) ** 2; n = int((len(m) / SR - ph) / P); fr = SR / 4 / 120
    B = np.array([C[:, int((ph + b * P) * fr):int((ph + (b + 1) * P) * fr)].mean(1) for b in range(n)]); B /= np.linalg.norm(B, axis=1, keepdims=True) + 1e-9
    K = np.array([lo[int((ph + b * P) * SR):int((ph + b * P + 0.09) * SR)].mean() for b in range(n)]); K = K / (np.convolve(K, np.ones(9) / 9, 'same') + 1e-12)
    nov = np.array([0] + [1 - B[i] @ B[i - 1] for i in range(1, n)]); sc = [(nov[k::4].mean() / nov.mean()) * (0.4 + 0.6 * K[k::4].mean() / K.mean()) for k in range(4)]; o = np.argsort(sc)[::-1]
    bar0 = (ph + int(o[0]) * P); bar0 -= 4 * P * np.floor((bar0 + 0.03) / (4 * P)); return dict(bpm=bpm, conc=float(abs(c) / d.sum()), drift_ms=drift * 1000, bar0=float(bar0), bar=4 * P, down_ratio=float(sc[o[0]] / sc[o[1]]))

# ───────────────────────── 调性 ─────────────────────────
KEYS = {'Krumhansl': ([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]),
        'Temperley': ([.748, .060, .488, .082, .670, .460, .096, .715, .104, .366, .057, .400], [.712, .084, .474, .618, .049, .460, .105, .747, .404, .067, .133, .330]),
        'Albrecht': ([.238, .006, .111, .006, .137, .094, .016, .214, .009, .080, .008, .081], [.220, .006, .104, .123, .019, .103, .012, .214, .062, .022, .061, .052])}
PENTA = [0, 2, 4, 7, 9]
def semis(m):
    """半音能量图（128×帧）：谐波部分谱峰 + 抛物线插值，顺便给调律偏差（音分）"""
    y = resample_poly(m, 1, 4); s = SR // 4; N = 8192; f, t, Z = stft(y, s, nperseg=N, noverlap=N - 600, boundary='zeros'); S = np.abs(Z); H = np.minimum(S, median_filter(S, size=(1, 9)))
    I, J = np.nonzero((H[1:-1] > H[:-2]) & (H[1:-1] >= H[2:])); I = I + 1; q = (f[I] > 30) & (f[I] < 4200); I, J = I[q], J[q]
    a, b, c = (np.log(H[I + k, J] + 1e-9) for k in (-1, 0, 1)); mi = 69 + 12 * np.log2((I + 0.5 * (a - c) / (a - 2 * b + c - 1e-12)) * s / N / 440); k = np.round(mi).astype(int); w = H[I, J] * np.exp(-0.5 * ((mi - k) / 0.25) ** 2)
    out = np.zeros((128, S.shape[1])); np.add.at(out, (k, J), w); tune = np.angle(np.sum(H[I, J] * np.exp(2j * np.pi * (mi - k)))) / (2 * np.pi) * 100; return out, t, float(tune)
def fold(q, lo=45, hi=96, p=0.7): c = np.zeros(12); np.add.at(c, np.arange(lo, hi) % 12, q[lo:hi] ** p); return c / (c.max() + 1e-12)
def key_of(c):  # 每套模板给出最像的大/小调
    r = {}
    for n, (ma, mi) in KEYS.items(): s = sorted(((float(np.corrcoef(c, np.roll(t, k))[0, 1]), k, md) for k in range(12) for t, md in ((ma, 'maj'), (mi, 'min'))), reverse=True); r[n] = (s[0], next(x for x in s if (x[1] + (0 if x[2] == 'maj' else 3)) % 12 != (s[0][1] + (0 if s[0][2] == 'maj' else 3)) % 12))
    return r
def penta_fit(c):
    """五声音阶贴合度：五个音占的能量，减去与它们差半音的冲突能量。滚东西的音效只用这五个音"""
    s = sorted(((float(sum(c[(k + i) % 12] for i in PENTA) - 0.5 * sum(c[(k + i) % 12] for i in (1, 3, 6, 8, 10))) / c.sum(), k) for k in range(12)), reverse=True); return s
def tonality(m):
    Q, t, tune = semis(m); c = fold(Q.mean(1)); ks = key_of(c); pf = penta_fit(c); seg = [penta_fit(fold(Q[:, (t >= s) & (t < s + 8)].mean(1)))[0][1] for s in np.arange(0, t[-1] - 8, 8)]
    root = pf[0][1]; tpl = [((v[0][1] + (0 if v[0][2] == 'maj' else 3)) % 12) for v in ks.values()]
    # 关系调视为一致；上下五度的邻调算半票（五声音阶只差一个音）
    near = lambda k: 1.0 if k == root else 0.5 if (k - root) % 12 in (5, 7) else 0.0
    conf = float(np.mean([near(k) for k in tpl]) * 0.4 + np.mean([near(k) for k in seg]) * 0.4 + min(1, (pf[0][0] - pf[1][0]) / 0.06) * 0.2)
    # 大调还是关系小调：三套模板各投一票，再加低音主音一票
    low = fold(Q.mean(1), 28, 50, 1.0); rel = (root + 9) % 12; cc = lambda t, k: np.corrcoef(c, np.roll(t, k))[0, 1]; minor = sum(cc(mi, rel) > cc(ma, root) for ma, mi in KEYS.values()) + (low[rel] > low[root]) * 0.9 > 1.95
    return dict(penta=root, minor=bool(minor), key=f"{PC[(root + 9) % 12]} 小调" if minor else f"{PC[root]} 大调", conf=round(conf, 2), tune=round(tune, 1), templates={k: f"{PC[v[0][1]]}{'' if v[0][2] == 'maj' else 'm'} {v[0][0]:.2f}" for k, v in ks.items()}, seg=[PC[k] for k in seg], chroma=[round(float(v), 2) for v in c])

TRIAD = {**{PC[r]: (r, (r + 4) % 12, (r + 7) % 12) for r in range(12)}, **{PC[r] + 'm': (r, (r + 3) % 12, (r + 7) % 12) for r in range(12)}}
def chords(m, grid, bar, penta):
    """逐小节认和弦（24 个三和弦模板 + 低音加权），换算成“五声里哪几级是和弦音”，例如 '024'。滚东西的旋律每小节第一颗落在这几级上"""
    Q, t, _ = semis(m); P = [(penta + i) % 12 for i in PENTA]; out, name = [], []
    for b in range(int(np.ceil((len(m) / SR - grid) / bar - 0.2))):
        a = grid + b * bar; q = (t >= a + 0.03) & (t < a + bar - 0.05); c = fold(Q[:, q].mean(1), 45, 90, 0.6); lo = fold(Q[:, q].mean(1), 28, 52, 0.8)
        sc = {n: np.mean([c[i] for i in tr]) - 0.5 * np.mean([c[i] for i in range(12) if i not in tr]) + 0.25 * lo[tr[0]] + 0.08 * lo[tr[2]] for n, tr in TRIAD.items()}; n = max(sc, key=sc.get); d = [i for i in range(5) if P[i] in TRIAD[n]]
        if len(d) < 2: d = sorted(range(5), key=lambda i: -c[P[i]])[:2]  # 和弦在调外：退回这一小节里最响的两级
        out.append(''.join(map(str, sorted(d)))); name.append(n)
    return ' '.join(out), ' '.join(name)

# ───────────────────────── 循环点 ─────────────────────────
def loops(m, bar0, bar):
    """逐个小节间隔做波形相关：前一小节、本小节、后一小节都像，才算能接"""
    nb = int((len(m) / SR - bar0) / bar); L = int(bar * SR); B = [m[int(round((bar0 + b * bar) * SR)):][:L] for b in range(nb)]; B = [b for b in B if len(b) == L]; nb = len(B); E = np.array([np.linalg.norm(b) + 1e-9 for b in B]); M = np.array(B); G = (M @ M.T) / np.outer(E, E); r = []
    for off in range(16, nb - 1):
        for s in range(1, nb - off - 1): r.append((round(float(min(G[s - 1, s - 1 + off], G[s, s + off], G[s + 1, s + 1 + off])), 3), s, s + off))
    r.sort(reverse=True); return r, G

def analyze_one(n):
    x = load(os.path.join(SRC, n + '.wav')); m = x.mean(1); b = beats(m, bpm_of(n)); k = tonality(m); e = np.abs(x).max(1); on, off = np.argmax(e > 0.004) / SR, (len(e) - np.argmax(e[::-1] > 0.002)) / SR; lp, _ = loops(m, b['bar0'], b['bar'])
    return n, dict(dur=round(len(m) / SR, 3), first=round(float(on), 4), last=round(float(off), 3), lufs=round(lufs(x), 1), lra=round(lra(x), 1), tp=round(true_peak(x), 1), **b, **k, loops=lp[:4])
def analyze():
    os.makedirs(LOG, exist_ok=True)
    with ProcessPoolExecutor(11) as ex: R = dict(ex.map(analyze_one, NAMES))
    for n, r in R.items():
        print(f"■ {n:9s} {r['dur']:7.2f}s  声音 {r['first']:.3f}~{r['last']:.2f}s  {r['bpm']:.2f} BPM(集中度 {r['conc']:.2f}, 分段漂移 ≤{r['drift_ms']:.0f}ms)  第一条小节线 {r['bar0']:+.3f}s(判据比 {r['down_ratio']:.1f})  {r['lufs']:.1f} LUFS LRA {r['lra']:.1f} 真峰 {r['tp']:+.1f}")
        print(f"   调性 {r['key']}（可信度 {r['conf']:.2f}，调律 {r['tune']:+.1f} 音分）五声 {' '.join(PC[(r['penta'] + i) % 12] for i in PENTA)}  模板 {r['templates']}  分段 {' '.join(r['seg'])}")
        print('   最像的循环：' + '  '.join(f"小节{s}→{e} 相关 {c:.2f}" for c, s, e in r['loops']))
    json.dump(R, open(os.path.join(LOG, 'music_report.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1, default=float); return R

# ───────────────────────── 选段计划 ─────────────────────────
PLAN = {
    'title': dict(src='title1_1', start=0, entry=0, s=4, e=36, shift=0.40, xf=0.5, width=1.0, low=0, light=0, kbps=128,
        why='八音盒和独奏领唱，前 60 秒没有鼓和低音，每秒起音不到 3 个，比 1_2 更像摇篮；第 4 与第 36 小节都是“伴奏收住、独奏弱起”的同一句，旋律相同，在弱起前的余音里交叠最自然'),
    'table': dict(src='main1_1', start=0, entry=0, s=13, e=49, shift=0, xf=0.06, width=0.72, low=-5.0, light=1, kbps=136,
        why='低频占比最小、颗粒感最强，适合桌面上的小世界；再把打击层压低 5~8dB、收窄声场、减低频，做成“小编配”'),
    'yard': dict(src='main1_2', start=24, entry=48, s=26, e=66, shift=0, xf=0.06, width=1.05, low=0, high=1.5, light=0, kbps=136,
        why='同一主题的另一版、完整编配，从声场最宽的第 48 小节进；循环覆盖主题、舒缓段、宽声场段共 80 秒'),
    'street': dict(src='big1_1', start=0.36, entry=1, s=14, e=46, shift=0, xf=0.06, width=1.35, low=0, light=0, kbps=144,
        why='D 大调，锣镲最多、频谱重心最高，最像庙会；自带一小节渐强的引子，正好压着上一首推进来。1_2 是 ♭A 大调，偏暗'),
    'city': dict(src='epic1_1', start=0, entry=0, s=9, e=45, shift=0, xf=0.06, width=1.25, low=1.0, high=2.5, light=0, kbps=144,
        why='Gm–F–♭B–♭E 的史诗进行，72 秒波形级重复；1_2 最像的两处相关只有 0.29，接不出无缝循环'),
}
FINALE_SRC, FIN_HOLD = 'finale1_1', 2.0
FINALE_WHY = '铺垫停在属和弦 A 上滚奏，爆发落在主和弦 D，收在 D 大三和弦；声场最宽（侧/中 0.28），呼吸段与高潮差 8dB。原曲没有真正的静，这里在滚奏顶点切断、留一小节空白再炸'
TARGET, CEIL, LAME = -16.0, -1.9, 0.44  # LAME 在这个码率区间会自作主张乘 0.95，先补回去

def shelf(x, f0, g, kind='low'):  # RBJ 搁架
    if g == 0: return x
    A, w = 10 ** (g / 40), 2 * np.pi * f0 / SR; c, al = np.cos(w), np.sin(w) / 2 * np.sqrt(2); q = 2 * np.sqrt(A) * al; k = 1 if kind == 'low' else -1
    b = [A * ((A + 1) - k * (A - 1) * c + q), k * 2 * A * ((A - 1) - k * (A + 1) * c), A * ((A + 1) - k * (A - 1) * c - q)]; a = [(A + 1) + k * (A - 1) * c + q, -k * 2 * ((A - 1) + k * (A + 1) * c), (A + 1) + k * (A - 1) * c - q]
    return lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0)
def lighten(x):
    """小编配：谐波/打击软分离，打击层低频 -8dB、中频 -5dB、高频 -3dB。用维纳式软掩模，减得不多所以没有水声"""
    out = np.zeros_like(x); N = 4096; hop = 1024; f, _, Z0 = stft(x.mean(1), SR, nperseg=N, noverlap=N - hop); S = np.abs(Z0); H, P = median_filter(S, size=(1, 17)), median_filter(S, size=(31, 1)); mk = P ** 2 / (H ** 2 + P ** 2 + 1e-12)
    g = 10 ** (np.interp(np.log2(np.maximum(f, 20)), np.log2([20, 150, 400, 3000, 6000, 24000]), [-8, -8, -5, -5, -3, -3]) / 20); G = 1 - mk * (1 - g[:, None])
    for c in range(2): _, _, Z = stft(x[:, c], SR, nperseg=N, noverlap=N - hop); out[:, c] = istft(Z * G, SR, nperseg=N, noverlap=N - hop)[1][:len(x)]
    return out
def widen(x, w): m, s = x.mean(1), (x[:, 0] - x[:, 1]) / 2; s = s * w; return np.stack([m + s, m - s], 1)
def fade(x, a=0.0, b=0.0):
    x = x.copy(); n, k = int(a * SR), int(b * SR)
    if n: x[:n] *= (0.5 - 0.5 * np.cos(np.linspace(0, np.pi, n)))[:, None]
    if k: x[-k:] *= (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, k)))[:, None]
    return x
def tail_ir(sec, rt_lo, rt_hi, seed):  # 夜空下的余音：低频留得久，高频散得快，左右不相关
    r = np.random.default_rng(seed); n = int(sec * SR); t = np.arange(n) / SR; o = []
    for _ in range(2):
        w = r.standard_normal(n); lo = sosfiltfilt(butter(2, 500, 'lowpass', fs=SR, output='sos'), w); mi = sosfiltfilt(butter(2, [500, 2800], 'bandpass', fs=SR, output='sos'), w); hi = sosfiltfilt(butter(2, [2800, 9000], 'bandpass', fs=SR, output='sos'), w)
        o.append(lo * np.exp(-6.9 * t / rt_lo) + mi * np.exp(-6.9 * t / ((rt_lo + rt_hi) / 2)) * 0.8 + hi * np.exp(-6.9 * t / rt_hi) * 0.5)
    h = np.stack(o, 1); h[:int(0.012 * SR)] *= np.linspace(0, 1, int(0.012 * SR))[:, None]; return h / np.sqrt((h ** 2).sum(0))
def rms(x): return float(np.sqrt(np.mean(x ** 2)) + 1e-12)
def clean(x): return sosfiltfilt(butter(2, 18, 'highpass', fs=SR, output='sos'), x, axis=0)  # 去直流和听不见的超低频；零相位，不动拍点

def finale_edit(x, bar0):
    """[0,20) 铺垫 → 在滚奏顶点切断，短促暗尾 → 一小节静 → 原 20 秒处的爆发；结尾给最后一击接上长余音"""
    at = lambda s: int(round((bar0 + s) * SR)); cut = at(20.0) - int(0.006 * SR); a = x[:cut].copy(); hold = int(FIN_HOLD * SR); n_out = int((76.0 + FIN_HOLD + 5.4) * SR); y = np.zeros((n_out, 2)); y[:cut] = fade(a, 0, 0.008)
    ir = tail_ir(1.1, 0.75, 0.35, 5); seg = fade(x[cut - int(0.5 * SR):cut], 0.2, 0.004); w = np.stack([fftconvolve(seg[:, c], ir[:, c]) for c in range(2)], 1); w = w[len(seg):]; w *= 10 ** (-13 / 20) * rms(seg[-4800:]) / rms(w[:4800]); w = fade(w, 0, 0.35); y[cut:cut + len(w)] += w
    b0 = at(20.0) - int(0.002 * SR); body = fade(x[b0:at(75.62)], 0.0015, 0.55); p = b0 + hold; y[p:p + len(body)] += body
    # 收尾：原曲在 75.8 秒被切掉，用最后和弦自己的长混响续上去。最后一击 0.35 秒后余音就接手，每秒只落 6dB 左右，烟花收住以后还听得见和弦
    ir = tail_ir(7.4, 9.0, 3.4, 9); seg = fade(x[at(74.0):at(75.5)], 0.03, 0.4); w = np.stack([fftconvolve(seg[:, c], ir[:, c]) for c in range(2)], 1); ref = rms(x[at(74.3):at(74.5)]); k0 = int(0.55 * SR); w *= 0.95 * ref / rms(w[k0:k0 + int(0.3 * SR)]); up = np.ones(len(w)); q = int(0.5 * SR); up[:q] = np.linspace(0.05, 1, q) ** 1.5; w *= up[:, None]; p = at(74.0) + hold; e = min(len(w), n_out - p); y[p:p + e] += w[:e]
    return fade(y, 0, 2.4)

def encode(name, y, kbps):
    tmp = os.path.join(LOG, f'_{name}.wav'); w = wave.open(tmp, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); d = np.random.default_rng(3).triangular(-1, 0, 1, y.shape) / 32768; w.writeframes((np.clip(y + d, -1, 0.99997) * 32767).astype('<i2').tobytes()); w.close()
    out = os.path.join(OUT, f'm_{name}.mp3'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-compression_level', '0', '-joint_stereo', '1', '-map_metadata', '-1', '-id3v2_version', '0', out], check=True); os.remove(tmp); return os.path.getsize(out)
def build_one(a):
    t, R = a
    if t == 'finale':
        r = R[FINALE_SRC]; x = clean(load(os.path.join(SRC, FINALE_SRC + '.wav'))); y = finale_edit(x, r['bar0']); meta = dict(bpm=120.0, bar=2.0, grid=round(r['bar0'], 4), entry=round(r['bar0'], 4), lead=0.0, loop=None, xf=0.0); kb = 144; src = FINALE_SRC
    else:
        p = PLAN[t]; src = p['src']; r = R[src]; x = clean(load(os.path.join(SRC, src + '.wav'))); bar, b0 = r['bar'], r['bar0']; pre = 0.1; t0 = max(0.0, b0 + p['start'] * bar - pre); t1 = b0 + p['e'] * bar + p['shift'] + p['xf'] / 2 + 0.25; y = x[int(t0 * SR):int(t1 * SR)]
        if p['light']: y = lighten(y)
        y = widen(shelf(shelf(y, 150, p['low']), 5000, p.get('high', 0), 'high'), p['width']); y = fade(y, 0.004, 0.06); f = lambda b: b0 + b * bar - t0
        meta = dict(bpm=r['bpm'], bar=bar, grid=round(f(p['entry']) % bar, 4), entry=round(f(p['entry']), 4), lead=round(min(f(p['entry']), 0.1 if p['start'] == int(p['start']) else f(p['entry'])), 4), loop=[round(f(p['s']) + p['shift'], 4), round(f(p['e']) + p['shift'], 4)], xf=p['xf']); kb = p['kbps']
    # 循环曲按循环段计响度，终曲按全曲
    ref = y if not meta['loop'] else y[int(meta['loop'][0] * SR):int(meta['loop'][1] * SR)]; y = y * 10 ** ((TARGET + LAME - lufs(ref)) / 20); y, gr = limit(y, CEIL); sz = encode(t, y, kb)
    return t, dict(file=f'm_{t}.mp3', dur=round(len(y) / SR, 5), **meta, src=src, key=r['key'], conf=r['conf'], penta=r['penta'], minor=r['minor'], size=sz, kbps=kb, gr=round(gr, 1))
def build(R, only=()):
    p = os.path.join(LOG, 'music_meta.json'); M = json.load(open(p, encoding='utf-8')) if only else {}
    with ProcessPoolExecutor(6) as ex: M.update(ex.map(build_one, [(t, R) for t in [*PLAN, 'finale'] if not only or t in only]))
    json.dump(M, open(os.path.join(LOG, 'music_meta.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1); return M

# ───────────────────────── 复核与生成 tracks.ts ─────────────────────────
def check(M):
    Y = {t: ffread(os.path.join(OUT, m['file'])) for t, m in M.items()}; tot = 0
    for t, m in M.items():
        y = Y[t]; tot += m['size']; s = f"□ {t:7s} ← {m['src']:9s} {len(y) / SR:7.2f}s {m['size'] / 1e6:.2f}MB@{m['kbps']}k  真峰 {true_peak(y):+.2f}dBTP 限幅 {m['gr']}dB  {m['key']}"
        if m['loop']:
            a, b = m['loop']; seg = y[int(a * SR):int(b * SR)]; w = int(0.5 * SR); A, B = y[int(a * SR) - w:int(a * SR) + w // 4].mean(1), y[int(b * SR) - w:int(b * SR) + w // 4].mean(1); c = float(A @ B / np.sqrt((A @ A) * (B @ B)))
            m['lufs'] = round(lufs(seg), 1); bars = (b - a) / m['bar']; s += f"  循环 {a:.3f}→{b:.3f}s = {bars:.4f} 小节 响度 {m['lufs']} LUFS 接缝相关 {c:.2f} 接缝电平差 {db(rms(A) / rms(B)):+.1f}dB"
        else: m['lufs'] = round(lufs(y), 1); s += f"  响度 {m['lufs']} LUFS"
        m['chord'], nm = chords(y.mean(1), m['grid'], m['bar'], m['penta']); print(s); print('      和弦 ' + nm)
    print(f'   合计 {tot / 1e6:.2f}MB'); y = Y['finale']; m = y.mean(1); g = M['finale']['grid']; H = FIN_HOLD; tr = lambda s, w=0.05: transient(m, g + s, w); e = lambda a, b: db(rms(y[int(a * SR):int(b * SR)]))
    # 切断时刻：高频能量塌下去最快的地方
    y1 = np.abs(m[int(19.5 * SR):int(20.5 * SR)]); ev = np.sqrt(np.convolve(y1 ** 2, np.ones(240) / 240, 'same')); cut = 19.5 + float(np.argmax([ev[i - 480:i].mean() / (ev[i + 240:i + 720].mean() + 1e-5) for i in range(960, len(ev) - 960)]) + 960) / SR
    dead = next(s for s in np.arange(cut, cut + 2, 0.01) if e(s, s + 0.05) < -60); rise = next(s for s in np.arange(22.2, 21.5, -0.001) if db(np.abs(m[int(s * SR):int(s * SR) + 24]).max()) < -45) + 0.001
    C = dict(fuse=(0.0, '第一声火星（木鱼滴答）'), drum=(tr(4)[0], '鼓进来'), roll=(tr(18)[0], '滚奏加速，适合升空'), silence=(cut, '骤停，声音被切断'), dead=(dead, '彻底静下来（< -60dB）'), burst=(rise, '大爆发第一下'), breath=(tr(38 + H)[0], '全体收住的一击，呼吸段开始'), solo=(tr(39 + H)[0], '独奏进来'), swell=(tr(52 + H)[0], '重新推起'), climax=(tr(56 + H)[0], '最后高潮'), cadence=(tr(72 + H)[0], '最后一句终止'), last=(tr(74 + H)[0], '收尾一击'), end=(M['finale']['dur'], '余音散尽'))
    for k, (v, c) in C.items(): print(f"   {k:8s} {v:7.3f}s  {c}   前后 0.1s 电平 {e(max(0, v - 0.11), max(0.02, v - 0.01)):.0f} → {e(min(v + 0.01, len(y) / SR - 0.2), min(v + 0.11, len(y) / SR)):.0f} dB")
    # 重音表：爆发之后每拍/半拍上的强起音
    d, t = flux(m); hit = []
    for k in range(int((76 + H) * 4) + 1):
        s = g + k * 0.25; a, r = transient(m, s, 0.03); j = np.searchsorted(t, s); v = float(d[max(0, j - 3):j + 4].max()) if j < len(d) else 0; hit.append((round(a, 3), v, r))
    # 按前后 4 秒的局部水平归一，安静段和喧闹段都能挑出各自的重音；关键时刻必定入表
    v = np.array([h[1] for h in hit]); T = np.array([h[0] for h in hit]); loc = np.array([np.percentile(v[np.abs(T - a) < 4], 92) for a in T]); s = v / np.maximum(loc, np.percentile(v, 30)); key = [C[k][0] for k in ('drum', 'roll', 'burst', 'breath', 'solo', 'climax', 'cadence', 'last')]
    H2 = [(h[0], 1.0 if min(abs(h[0] - k) for k in key) < 0.02 else round(float(min(1, q)), 2)) for h, q in zip(hit, s) if (q > 0.62 and h[2] > 1.5 or min(abs(h[0] - k) for k in key) < 0.02) and not (cut - 0.03 < h[0] < rise - 0.03) and h[0] < C['last'][0] + 0.1]
    H2 = [h for i, h in enumerate(H2) if i == 0 or h[0] - H2[i - 1][0] > 0.05]; print(f'   重音 {len(H2)} 个，爆发后 {sum(h[0] > 21.9 for h in H2)} 个')
    write_ts(M, C, H2); return M
def write_ts(M, C, H):
    L = ['/** 由 tools/music_prep.py 生成，不要手改。时间单位都是秒，以 mp3 去掉编码延迟后的第 0 个采样为零点。 */', "import type { Track } from '../contracts';",
         'export interface TrackMeta {', '  file: string; /** 去掉编码延迟后的准确时长 */ dur: number; bpm: number; /** 一小节多长 */ bar: number;', '  /** 小节线相位：grid + k×bar */ grid: number;', '  /** 切进来时第一拍所在位置；它前面还有 lead 秒弱起可用 */ entry: number; lead: number;', '  /** 循环段 [起, 止)，两处波形对齐；xf 交叠时长。null = 只放一遍 */ loop: [number, number] | null; xf: number;', '  /** 贴合这首曲子的大调五声音阶主音（0=C），音效都按它取音；minor 只作参考 */ penta: number; minor: boolean; key: string; lufs: number;\n  /** 每小节的和弦音是五声里的哪几级（0~4），从 grid 那一小节数起，空格隔开 */ chord: string;', '}', 'export const TRACKS: Record<Track, TrackMeta> = {']
    for t, m in M.items():
        why = PLAN[t]['why'] if t in PLAN else FINALE_WHY; L += [f"  // {m['src']}：{why}", f"  {t}: {{ file: '{m['file']}', dur: {m['dur']}, bpm: {m['bpm']:g}, bar: {m['bar']:g}, grid: {m['grid']}, entry: {m['entry']}, lead: {m['lead']}, loop: {json.dumps(m['loop'])}, xf: {m['xf']}, penta: {m['penta']}, minor: {str(m['minor']).lower()}, key: '{m['key']}', lufs: {m['lufs']}, chord: '{m['chord']}' }},"]
    L += ['};', '/** 终曲关键时刻（对 musicTime()），实测误差 < 10ms。120 BPM，拍点 = burst + 0.5k */', 'export const FINALE_CUES = {'] + [f"  /** {c} */ {k}: {round(v, 3)}," for k, (v, c) in C.items()] + ['} as const;']
    L += ['/** 终曲重音：[时刻, 强度 0~1]，想让烟花踩点就照着放 */', 'export const FINALE_HITS: readonly (readonly [number, number])[] = [']
    for i in range(0, len(H), 12): L.append('  ' + ' '.join(f'[{a}, {b}],' for a, b in H[i:i + 12]))
    L += ['];', '']; p = os.path.join(ROOT, 'src', 'audio', 'tracks.ts'); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'w', encoding='utf-8', newline='\n').write('\n'.join(L)); print('   写入', os.path.relpath(p, ROOT))

if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8'); a = sys.argv[1:] or ['analyze', 'build', 'check']; J = lambda n: json.load(open(os.path.join(LOG, n), encoding='utf-8'))
    R = analyze() if 'analyze' in a else None; M = build(R or J('music_report.json'), [t for t in a if t in (*PLAN, 'finale')]) if 'build' in a else None
    if 'check' in a: check(M or J('music_meta.json'))
