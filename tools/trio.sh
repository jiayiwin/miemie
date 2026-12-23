#!/bin/bash
# 同时截三张不同进度的图并拼起来：tools/trio.sh out.jpg "query1" "query2" "query3" ["run js"]
O=$1; i=0; for q in "$2" "$3" "$4"; do node tools/shot.mjs "http://127.0.0.1:5628/?$q" logs/trio_$i.png --wait "window.READY" --t 1.3 ${5:+--run "$5"} > logs/trio_$i.log 2>&1 & i=$((i+1)); done; wait
cat logs/trio_0.log logs/trio_1.log logs/trio_2.log | grep -vE '^OK .* errors 0$' | head -30
python -c "
from PIL import Image
s=Image.new('RGB',(1000,1689)); [s.paste(Image.open(f'logs/trio_{i}.png').convert('RGB').resize((1000,563)),(0,i*563)) for i in range(3)]; s.save('$O',quality=88)"
