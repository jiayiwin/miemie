# -*- coding: utf-8 -*-
"""按 src/ 和 index.html 里出现过的字裁剪字体 -> public/data/{kuaile,wenkai}.woff2。改了文案重跑：python tools/fonts.py"""
import glob, io, os, sys
from concurrent.futures import ProcessPoolExecutor
from fontTools.ttLib import TTFont
from fontTools import subset, merge
OUT='public/data'
EXTRA='万事如意大吉恭喜发财新年快乐身体健康平安顺遂心想成好运来早生贵子一帆风五谷丰登阖家欢乐团圆美满福禄寿喜步高升金玉堂前程似锦学业有暴富脱单涨薪考试必过上岸我爱你妈爸爷奶老师朋友世界和幸天开吃喝玩乐无忧虑不加班准点下班放假回家羊气冲天丁未咩见瑞祥春夏秋冬日月星辰山河湖海花鸟鱼虫中国北京上海广州深圳明会更红火虎龙凤马猴鸡狗猪鼠牛兔蛇'
LIC={'kuaile':'Copyright 2018 The ZCOOL KuaiLe Project Authors (https://github.com/googlefonts/zcool-kuaile)','wenkai':'Copyright 2021-2023 LXGW (https://github.com/lxgw/LxgwWenKai)\nCopyright 2020 The Klee Project Authors (https://github.com/fontworks-fonts/Klee)'}
def sign(ft,who):
    """OFL 许可要求版权和许可声明跟着字体走。裁字时名字表清空了，这里写回去"""
    for i,v in {0:LIC[who],13:'This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is available with a FAQ at: https://openfontlicense.org',14:'https://openfontlicense.org'}.items(): ft['name'].setName(v,i,3,1,0x409)
def need():
    t=EXTRA+''.join(chr(c) for c in range(32,127))+'\u00a0，。！？、：；“”‘’（）《》…—·×～「」℃％＋－→←↑↓●○★☆'
    for f in glob.glob('src/**/*.ts',recursive=True)+glob.glob('src/**/*.css',recursive=True)+['index.html']:
        if os.path.exists(f): t+=open(f,encoding='utf-8').read()
    return {ord(c) for c in t if ord(c)>=32 and c not in '\ufeff'}
def one(a):
    f,want=a; ft=TTFont(f); have=set(ft.getBestCmap()); u=have&want
    if not u: return None
    o=subset.Options(); o.layout_features=[]; o.name_IDs=[]; o.notdef_outline=True; o.hinting=False; o.glyph_names=False; o.drop_tables+=['GSUB','GPOS','GDEF','vhea','vmtx','VORG','BASE','DSIG','gasp','STAT']
    s=subset.Subsetter(o); s.populate(unicodes=u); s.subset(ft); ft.flavor=None; b=io.BytesIO(); ft.save(b); return b.getvalue(),u
def build(name,files,want,ex):
    got=set(); parts=[]
    for r in ex.map(one,[(f,want) for f in files],chunksize=4):
        if r: parts.append(r[0]); got|=r[1]
    tmp=[]
    for i,p in enumerate(parts): q=f'build/font_{name}_{i}.ttf'; open(q,'wb').write(p); tmp.append(q)
    ft=merge.Merger(options=merge.Options(drop_tables=['GSUB','GPOS','GDEF'])).merge(tmp) if len(tmp)>1 else TTFont(tmp[0])
    sign(ft,'wenkai' if 'wenkai' in name else 'kuaile'); ft.flavor='woff2'; ft.save(f'{OUT}/{name}.woff2'); [os.remove(q) for q in tmp]
    miss=''.join(chr(c) for c in sorted(want-got) if c>0x2e7f); print(name,'字数',len(got),os.path.getsize(f'{OUT}/{name}.woff2')//1024,'KB 缺',miss[:60])
if __name__=='__main__':
    os.makedirs('build',exist_ok=True); w=need()
    with ProcessPoolExecutor(12) as ex:
        build('kuaile',sorted(glob.glob('node_modules/@fontsource/zcool-kuaile/files/*-400-normal.woff2')),w,ex)
        build('wenkai',sorted(glob.glob('node_modules/lxgw-wenkai-webfont/files/lxgwwenkai-regular*.woff2')),w,ex)
