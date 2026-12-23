#!/bin/bash
# tools/big.sh out.jpg "query|t[|js][|WxH]" … 最多 4 张 1600x900 拼 2x2
out=$1; shift; i=0
for a in "$@"; do IFS='|' read -r q t js sz <<< "$a"; node tools/shot.mjs "http://127.0.0.1:5628/?$q" logs/_b$i.png --wait "window.READY" --t $t --size ${sz:-1600x900} --timeout 110 ${js:+--run "$js"} 2>&1 | grep -v "errors 0" & i=$((i+1)); done; wait
python - "$out" $i <<'PY'
import sys
from PIL import Image
n=int(sys.argv[2]); W,H=1200,675; s=Image.new('RGB',(W*min(n,2),H*((n+1)//2)))
for i in range(n):
    im=Image.open(f'logs/_b{i}.png').convert('RGB'); k=min(W/im.width,H/im.height); im=im.resize((int(im.width*k),int(im.height*k)),3); s.paste(im,((i%2)*W+(W-im.width)//2,(i//2)*H+(H-im.height)//2))
s.save(sys.argv[1],quality=88)
PY
