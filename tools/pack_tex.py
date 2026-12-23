# -*- coding: utf-8 -*-
"""地面贴图：裁方、做成无缝、压成 webp"""
import os, numpy as np
from PIL import Image, ImageFilter
S='assets-src/ai/tex/'; O='public/data/'
def load(n,s,crop=.04):
    im=Image.open(S+n).convert('RGB'); w,h=im.size; m=min(w,h); c=int(m*crop); x=(w-m)//2; y=(h-m)//2; return im.crop((x+c,y+c,x+m-c,y+m-c)).resize((s,s),Image.LANCZOS)
def seamless(im,b=.16):
    a=np.asarray(im).astype(np.float32); n=a.shape[0]; r=np.roll(np.roll(a,n//2,0),n//2,1); t=np.abs(np.linspace(-1,1,n)); e=np.clip((t-(1-2*b))/(2*b),0,1); e=e*e*(3-2*e); m=np.maximum(e[:,None],e[None,:])[...,None]
    rng=np.random.default_rng(3); q=Image.fromarray((rng.random((n//16,n//16))*255).astype(np.uint8)).resize((n,n),Image.BICUBIC); nz=(np.asarray(q).astype(np.float32)/255-.5)[...,None]; m=np.clip(m+nz*.7*(m>0)*(m<1),0,1)
    return Image.fromarray(np.clip(a*(1-m)+r*m,0,255).astype(np.uint8))
def flatten(im,r,k=.8):
    a=np.asarray(im).astype(np.float32); lo=np.asarray(im.filter(ImageFilter.GaussianBlur(r))).astype(np.float32); return Image.fromarray(np.clip(a-(lo-lo.mean((0,1)))*k,0,255).astype(np.uint8))
def save(im,n,q): im.save(O+n+'.webp',quality=q,method=6); print(n,im.size,os.path.getsize(O+n+'.webp')//1024,'KB')
save(Image.open(S+'tex_cloth_2.png').convert('RGB').resize((2048,2048),Image.LANCZOS),'cloth',80)
save(seamless(flatten(load('tex_snow_1.png',1024),60)),'snow',76)
save(seamless(flatten(load('tex_brick_1.png',1024),80,.6),.12),'brick',78)
save(seamless(flatten(load('tex_slab_1.png',1024),80,.6),.12),'slab',78)
w=flatten(load('tex_wool_1.png',512),30,1).convert('L'); a=np.asarray(w).astype(np.float32); a=(a-a.mean())/a.std()*.19+.5; w=Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)); save(seamless(w.convert('RGB')).convert('RGB'),'wool',84)
sh=Image.new('RGB',(1600,400)); 
for i,n in enumerate(('snow','brick','slab','wool')):
    t=Image.open(O+n+'.webp').convert('RGB').resize((200,200)); [sh.paste(t,(i*400+x*200,y*200)) for x in (0,1) for y in (0,1)]
sh.save('logs/tex_tiles.jpg',quality=85)
