"""小游戏用的六首曲子：从母带重新压成 64 kbps（网页版是 128～144；96 更亮一点，但整包要大 2.1 MB，会过 20 MB），剪辑和响度照 music_prep.py 的来，拍点一个采样都不动。
python tools/wx_music.py  → build/wx/pkg/m_*.mp3，压完跟网页版逐首对齐位置和响度"""
import json, os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import music_prep as M
KBPS, DST = 64, os.path.join(M.ROOT, 'build', 'wx', 'pkg')
def one(t):
    web = M.OUT; raw = M.encode; M.OUT = DST; M.LOG = os.path.join(M.ROOT, 'build', 'wx'); M.encode = lambda n, y, k: raw(n, y, KBPS)
    R = json.load(open(os.path.join(M.ROOT, 'logs', 'music_report.json'), encoding='utf-8')); m = M.build_one((t, R))[1]
    a, b = M.ffread(os.path.join(web, m['file'])).mean(1), M.ffread(os.path.join(DST, m['file'])).mean(1); n = min(len(a), len(b)); s = slice(n // 3, n // 3 + 48000 * 8); L = 200
    c = [float(a[s] @ b[s.start + k:s.stop + k]) for k in range(-L, L + 1)]; k = int(np.argmax(c)) - L; q = b[s.start + k:s.stop + k]; r = c[k + L] / np.sqrt((a[s] @ a[s]) * (q @ q))
    return f"{t:7s} {m['size'] / 1048576:.2f} MB  长度差 {len(b) - len(a)} 采样  错位 {k} 采样  相关 {r:.4f}  响度差 {M.lufs(M.ffread(os.path.join(DST, m['file']))) - M.lufs(M.ffread(os.path.join(web, m['file']))):+.2f} LU", m['size']
if __name__ == '__main__':
    with ProcessPoolExecutor(3) as ex: r = list(ex.map(one, [*M.PLAN, 'finale']))
    print('\n'.join(x[0] for x in r)); print(f'合计 {sum(x[1] for x in r) / 1048576:.2f} MB')
