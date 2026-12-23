"""把 ui_cmp.mjs --shot 存下的两组截图（_a 网页、_b 小游戏）逐张比，差得多的排前面，拼成对照图。
用法：python tools/wxsim/shot_cmp.py 目录 [--only title,hud] [--top 6] [--out 目录]"""
import sys, os, glob
import numpy as np
from PIL import Image
a = sys.argv[1:]; d = a[0]; opt = lambda k, v: a[a.index('--' + k) + 1] if '--' + k in a else v
only = [x for x in opt('only', '').split(',') if x]; top = int(opt('top', '6')); out = opt('out', os.path.join(d, 'cmp')); os.makedirs(out, exist_ok=True); rows = []
for f in sorted(glob.glob(os.path.join(d, '*_a.png'))):
    k = os.path.basename(f)[:-6]
    if only and k.split('_')[0] not in only: continue
    g = f[:-6] + '_b.png'
    if not os.path.exists(g): continue
    A = np.asarray(Image.open(f).convert('RGB'), np.float32); B = np.asarray(Image.open(g).convert('RGB'), np.float32)
    if A.shape != B.shape: print(k, '大小不一样', A.shape, B.shape); continue
    # 右上角模拟的胶囊不算
    D = np.abs(A - B).max(2); h, w = D.shape; s = w / float(k.split('_')[1].split('x')[0]); D[int(0):int(40 * s), int(w - 105 * s):] = 0
    # 3×3 里取最小，错开半个像素的边不算差
    P = np.pad(D, 1, mode='edge'); M = np.min([P[y:y + h, x:x + w] for y in range(3) for x in range(3)], axis=0)
    rows.append((float((M > 28).mean() * 100), float(D.mean()), k, A, B, D))
rows.sort(key=lambda r: -r[0])
for r in rows: print(f'{r[2]:28s} 明显不同 {r[0]:6.3f}%  平均差 {r[1]:5.2f}')
for r in rows[:top]:
    im = np.concatenate([r[3], r[4], np.repeat(np.clip(r[5] * 3, 0, 255)[..., None], 3, 2)], 1).astype(np.uint8); Image.fromarray(im).save(os.path.join(out, r[2] + '.png'))
