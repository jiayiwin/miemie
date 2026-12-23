# -*- coding: utf-8 -*-
"""把一批图拼成一张带编号的预览，省得一张张看。 contact.py out.jpg cols cell file..."""
import sys, os
from PIL import Image, ImageDraw, ImageFont
out,cols,cell=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); fs=sys.argv[4:]
rows=(len(fs)+cols-1)//cols
first=Image.open(fs[0]); ar=first.height/first.width; ch=int(cell*ar)
S=Image.new('RGB',(cols*cell,rows*(ch+18)),(28,30,44)); d=ImageDraw.Draw(S)
try: ft=ImageFont.truetype('msyh.ttc',13)
except: ft=None
for i,f in enumerate(fs):
    im=Image.open(f).convert('RGBA'); im.thumbnail((cell,ch),Image.LANCZOS)
    b=Image.new('RGBA',im.size,(74,78,98,255)); b.alpha_composite(im)
    x,y=(i%cols)*cell,(i//cols)*(ch+18); S.paste(b.convert('RGB'),(x+(cell-im.width)//2,y+18)); d.text((x+4,y+1),os.path.basename(f),fill=(255,230,170),font=ft)
S.save(out,quality=86); print(out,S.size)
