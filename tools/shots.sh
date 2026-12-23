#!/bin/bash
# 同时截多张并拼图：tools/shots.sh out.jpg 列数 单张宽 [--common "..."] -- "query|run|t" ...
O=$1; COL=$2; W=$3; shift 3; i=0; mkdir -p logs/sh; rm -f logs/sh/*.png logs/sh/*.log
for s in "$@"; do IFS='|' read -r q r t sz <<< "$s"; node tools/shot.mjs "http://127.0.0.1:5628/?$q" logs/sh/$(printf %02d $i).png --wait "window.READY" --t ${t:-1} --size ${sz:-1280x720} ${r:+--run "$r"} > logs/sh/$(printf %02d $i).log 2>&1 & i=$((i+1)); if [ $((i%6)) = 0 ]; then wait; fi; done; wait
cat logs/sh/*.log | grep -vE 'errors 0$' | sort | uniq -c | head -20
python - "$O" $COL $W <<'PY'
import sys,glob
from PIL import Image
o,c,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); f=sorted(glob.glob('logs/sh/*.png')); im=[Image.open(x).convert('RGB') for x in f]; im=[x.resize((w,int(x.height*w/x.width))) for x in im]; rows=[im[i:i+c] for i in range(0,len(im),c)]; H=sum(max(x.height for x in r) for r in rows); s=Image.new('RGB',(w*c,H)); y=0
for r in rows:
    for i,x in enumerate(r): s.paste(x,(i*w,y))
    y+=max(x.height for x in r)
s.save(o,quality=87); print(s.size)
PY
