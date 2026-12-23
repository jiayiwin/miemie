# -*- coding: utf-8 -*-
"""npz + 重新烘好的贴图（tools/bake_tex.py） -> public/data/{props,mesh,points}.json + tex{0..3}.webp。发光部分写进 alpha（A=1-e/2）。"""
import os,re,sys,json,struct,io,colorsys
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
sys.path[:0]=['tools','tools/blender','assets-src/ai']
import list as L, squeeze
from prop_fix import FLAT
SRC=os.environ.get('PROPS_SRC','build/props'); OUT=os.environ.get('PROPS_OUT','public/data'); os.makedirs(OUT,exist_ok=True); os.makedirs('build/tex',exist_ok=True)
cat=re.findall(r"^\s*I\('([a-z0-9_]+)',\s*(\d)",open('src/level/catalog.ts',encoding='utf-8').read(),re.M)
def crop_obj(im,thr=26):
    a=np.asarray(im.convert('RGB')).astype(int); bg=np.median(np.concatenate([a[:6].reshape(-1,3),a[-6:].reshape(-1,3)]),0); m=(np.abs(a-bg).sum(2)>thr*2); ys=np.where(m.mean(1)>.02)[0]; xs=np.where(m.mean(0)>.02)[0]; return im.crop((xs[0],ys[0],xs[-1]+1,ys[-1]+1))
FI='assets-src/ai/flat/flat_%s_1.png'
def flat_tex(k):
    S=512; T=Image.new('RGB',(S,S),(120,20,20)); f=lambda n,z=0:(lambda c:c.crop((int(c.width*z),int(c.height*z),int(c.width*(1-z)),int(c.height*(1-z)))))(crop_obj(Image.open(FI%n).convert('RGB')))
    put=lambda im,h:T.paste(im.resize((S//2,S),Image.LANCZOS),(0 if h==0 else S//2,0))
    if k.startswith('mahjong'): put(f({'yang':'mj_yang','fa':'mj_fa','zhong':'mj_zhong'}[k[8:]],.03),0); T.paste((42,120,66),(S//2,0,S,S))
    elif k=='coin': c=f('coin'); put(c,0); put(c,1)
    elif k=='card': put(f('card',.012),0); put(f('cardback',.012),1)
    elif k=='hongbao': c=f('hongbao',.01); put(c,0); T.paste((176,24,26),(S//2,0,S,S))
    elif k=='fu': 
        c=crop_obj(Image.open(FI%'fu').convert('RGB')); put(c,0); T.paste((170,22,24),(S//2,0,S,S))
    elif k=='couplet': put(f('couplet_a',.004),0); put(f('couplet_b',.004),1)
    elif k=='chopstick': d=ImageDraw.Draw(T); d.rectangle((0,0,S,S),fill=(96,46,26)); d.rectangle((0,0,S,70),fill=(214,160,60)); d.rectangle((0,84,S,96),fill=(214,160,60))
    elif k=='dice':
        d=ImageDraw.Draw(T); d.rectangle((0,0,S,S),fill=(246,238,222)); pip=lambda cx,cy,n,col,ox:[d.ellipse((ox+x*256-r,y*512-r*2,ox+x*256+r,y*512+r*2),fill=col) for (x,y),r in n]
        P={1:[((.5,.5),46)],4:[((x,y),25) for x in(.27,.73) for y in(.27,.73)],6:[((x,y),25) for x in(.27,.73) for y in(.23,.5,.77)]}
        pip(0,0,P[1],(200,24,28),0); pip(0,0,P[6],(30,40,80),256)
    return T
WIN='house house2 apartment oldblock shop pagoda drumtower temple citygate train loco bus stage boat ferris stall_food gate arch citywall'.split()
BODY='lantern lamp_rabbit lamp_fish lamp_horse lamp_dragon sheep_lamp sheep_lantern stall_lantern lamppost pine'.split()
def emissive(k,im):
    a=np.asarray(im).astype(np.float32)/255; mx=a.max(2); mn=a.min(2); d=np.maximum(mx-mn,1e-5); s=d/np.maximum(mx,1e-5)
    r,g,b=a[...,0],a[...,1],a[...,2]; h=np.where(mx==r,((g-b)/d)%6,np.where(mx==g,(b-r)/d+2,(r-g)/d+4))*60
    sm=lambda x,lo,hi:np.clip((x-lo)/(hi-lo),0,1)
    warm=sm(mx,.74,.95)*sm(s,.18,.38)*((h>22)&(h<56))
    red=((h<16)|(h>345))*sm(mx,.45,.8)*sm(s,.6,.85)
    if k in('loco','train','bus','temple','boat'): warm=sm(mx,.74,.95)*sm(s,.42,.62)*((h>22)&(h<58)) # 白漆和汉白玉不发光，只有窗和灯发光
    if k in WIN: e=warm*np.where(s>.92,.35,1)
    elif k in('lantern','lamppost','sheep_lantern','pine','citywall'): e=np.maximum(red*(.75 if k=='lantern' else .5),warm*.4) if k!='pine' else red*.6
    elif k in BODY: e=np.maximum(warm,sm(mx,.6,.95)*.6)
    elif k in('phone','tv','coder'): e=(sm(mx,.62,.9)*(s<.5) if k=='phone' else red*.8 if k=='tv' else ((h>180)&(h<240))*sm(mx,.6,.9))
    elif k=='speaker': e=sm(s,.6,.9)*sm(mx,.6,.9)
    elif k=='hotpot': e=red*.25
    else: return None
    e=np.asarray(Image.fromarray((np.clip(e,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8))); return e
BIG=set('table grandma grandpa auntie uncle kid coder vendor lion lamp_dragon stage arch shop drumtower temple citygate pagoda gate plumtree stall_food stall_goods stall_lantern hotpot fish chicken snackbox tv sheep_hill kumquat fruitbasket nian lamp_horse'.split())
def main():
    meta=[]; vb=[]; ib=[]; pts=[]; vo=io_=0; tiles=[]; miss=[]
    for li,(k,zone) in enumerate(cat):
        f=f'{SRC}/{k}.npz'
        if not os.path.exists(f): miss.append(k); continue
        d=np.load(f); half=d['half']; q=float(half.max()); M=dict(id=k,layer=li,half=[round(float(x),6) for x in half],q=q)
        for lod,z in enumerate(('','1','2')):
            if 'P'+z not in d.files: M['l%d'%lod]=M['l%d'%(lod-1)]; continue
            P,N,U,A,I=(d[c+z] for c in 'PNUAI')
            n=len(P); assert n<65536
            if lod==1 and I.shape==d['I'].shape and n==len(d['P']): M['l1']=M['l0']; continue
            ctr=np.array([0,half[1],0],np.float32); v=np.zeros(n,dtype=[('p','<i2',4),('n','i1',4),('u','<u2',2)])
            v['p'][:,:3]=np.clip(np.round((P-ctr)/q*32767),-32767,32767); v['n'][:,:3]=np.clip(np.round(N*127),-127,127); v['n'][:,3]=np.clip(A*127,0,127); v['u']=np.clip(np.round(U*65535),0,65535)
            M['l%d'%lod]=[vo,n,io_,len(I)]; vb.append(v.tobytes()); ib.append(I.astype('<u2').tobytes()); vo+=n; io_+=len(I)
        im=flat_tex(k) if k in FLAT else Image.open(f'build/bake/{k}.png').convert('RGB') if k!='table' else Image.open('assets-src/ai/tex/tex_cloth_2.png').convert('RGB')
        im=im.resize((512,512),Image.LANCZOS); a=np.asarray(im); e=emissive(k,im); al=np.full((512,512),255,np.uint8) if e is None else (255-(e.astype(np.float32)*.5)).astype(np.uint8)
        # 点云颜色：提饱和提亮，烟花里才好看
        SU=d['SU']; c=a[np.clip((SU[:,1]*511).astype(int),0,511),np.clip((SU[:,0]*511).astype(int),0,511)].astype(np.float32)/255
        l=c.mean(1,keepdims=True); c=np.clip(l+(c-l)*1.6,0,1); c=c/np.maximum(c.max(1,keepdims=True),.25); 
        sp=np.clip(np.round((d['SP']-np.array([0,half[1],0]))/q*127),-127,127).astype(np.int8); pts.append(np.concatenate([sp.view(np.uint8),(c*255).astype(np.uint8)],1).tobytes())
        im.save(f'build/tex/{k}.png'); rgba=np.dstack([a,al]); tiles.append((k,int(zone),512 if (k in BIG or max(half)>1.0) else 256 if max(half)<.03 else 384,Image.fromarray(rgba,'RGBA'))); meta.append(M)
    # 每个分区一张拼图，按格子排
    pages=[]
    for z in range(4):
        T=[t for t in tiles if t[1]==z]; T.sort(key=lambda t:-t[2]); 
        if not T: continue
        W=3072; x=y=rowh=0; place=[]
        for k,_,s,im in T:
            if x+s>W: x=0; y+=rowh; rowh=0
            place.append((k,x,y,s,im)); x+=s; rowh=max(rowh,s)
        H=y+rowh; pg=Image.new('RGBA',(W,H),(0,0,0,255))
        for k,x,y,s,im in place: pg.paste(im.resize((s,s),Image.LANCZOS),(x,y)); next(m for m in meta if m['id']==k)['tex']=[len(pages),x,y,s]
        pg.save(f'{OUT}/tex{z}.webp',quality=80,method=4,exact=True,alpha_quality=90); pages.append([W,H]); print('tex',z,W,H,os.path.getsize(f'{OUT}/tex{z}.webp')//1024,'KB')
    open('build/props_v1.bin','wb').write(struct.pack('<4I',0x59414e47,vo,io_,len(meta))+b''.join(vb)+b''.join(ib)); P=b''.join(pts); squeeze.dump(f'{OUT}/points.json',dict(about=squeeze.PABOUT,types=len(meta),count=1024),dict(xyzrgb=P))
    json.dump(dict(types=meta,pages=pages,npts=1024,layers=len(cat)),open(f'{OUT}/props.json','w'),separators=(',',':'))
    print('types',len(meta),'verts',vo,'idx',io_,'bin',os.path.getsize('build/props_v1.bin')//1024,'KB pts',len(P)//1024,'KB missing',miss)
main()
os.system(f'python tools/squeeze.py {OUT}/mesh.json {OUT}/props.json')  # 重排、量化、存差分，写成 public/data/mesh.json
