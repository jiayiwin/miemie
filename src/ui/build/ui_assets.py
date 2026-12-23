# -*- coding: utf-8 -*-
"""界面专用素材：从 AI 毛毡图里抠贴片、绣花、针脚，做无缝羊毛底纹，算一颗毛线球。
输出 public/data/ui_{wool,yarn,art,emb}.webp 和 src/ui/atlas.ts（图集坐标，自动生成）。
用法：python src/ui/build/ui_assets.py [wool] [yarn] [art] [emb]   （不带参数 = 全做）"""
import json, math, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
OUT='public/data/'; TMP='logs/ui/'; os.makedirs(TMP,exist_ok=True)
load=lambda f:np.asarray(Image.open(f).convert('RGB'),np.float32)/255
def save(img,name,q,aq=70):
    f=OUT+name; img.save(f,'WEBP',quality=q,method=6,alpha_quality=aq); print(name,img.size,os.path.getsize(f)//1024,'KB'); return os.path.getsize(f)
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def G(a,s): return nd.gaussian_filter(a,s)
def G3(a,s): return np.stack([nd.gaussian_filter(a[...,i],s) for i in range(a.shape[-1])],-1)

# ---------- 羊毛底纹：去掉低频，四边交叉淡化成无缝，灰度中性 ----------
def seamless(a,m):
    """把 (n+m) 的图折成 n 的无缝图：右/下多出来的 m 像素和左/上交叉淡化（按方差守恒混合，不糊）"""
    n=a.shape[0]-m; w=smooth(0,1,np.arange(m)/(m-1)); k=1/np.sqrt(w*w+(1-w)**2)
    r=a[:,:n].copy(); r[:,:m]=(a[:,:m]*w+a[:,n:n+m]*(1-w))*k; a=r
    r=a[:n].copy(); r[:m]=(a[:m]*w[:,None]+a[n:n+m]*(1-w)[:,None])*k[:,None]; return r
def wool(n=512,src=832,q=44):
    a=load('assets-src/ai/tex/tex_wool_1.png').mean(-1); a=a[90:90+src,96:96+src]
    a=a-G(a,40); m=int(src*.14); a=seamless(a,m); im=Image.fromarray(a).resize((n,n),Image.LANCZOS); a=np.asarray(im)
    a=a/a.std(); a=np.tanh(a*.55)/.55; a=np.clip(.5+a*.155,0,1)
    save(Image.fromarray((a*255+.5).astype(np.uint8)).convert('RGB'),'ui_wool.webp',q)
    Image.fromarray(np.tile((a*255).astype(np.uint8),(2,2))).save(TMP+'a_wool.png'); return a

# ---------- 毛线球：每组缠绕是一束平行小圆，后缠的压在上面；只烘绳股和遮蔽，方向光留给 CSS ----------
def yarn(n=288,ss=2,q=80):
    N=n*ss; w=load('assets-src/ai/tex/tex_wool_1.png').mean(-1); w=(w-G(w,30)); w/=w.std()
    y,x=np.mgrid[0:N,0:N]; R=N*.478; X=(x+.5-N/2)/R; Y=-(y+.5-N/2)/R; r2=X*X+Y*Y; Z=np.sqrt(np.clip(1-r2,0,1)); P=np.stack([X,Y,Z],-1)
    g=np.random.default_rng(56); col=np.zeros((N,N,3)); hgt=np.zeros((N,N)); ao=np.ones((N,N))
    base=np.array([.80,.105,.115]); dark=np.array([.33,.015,.04]); lite=np.array([.98,.30,.24])
    K=30
    for k in range(K+1):
        ax=g.normal(size=3)
        if k==K: ax=np.array([.50,.80,.33])
        if k==K-1: ax=np.array([-.74,.40,.54])
        if k==K-2: ax=np.array([.93,.10,.35])
        ax=ax/np.linalg.norm(ax); u=np.cross(ax,[.3,.2,.9]); u/=np.linalg.norm(u); v=np.cross(ax,u)
        c=P@ax; phi=np.arctan2(P@v,P@u); pitch=.108; cnt=20 if k==0 else int(g.integers(2,5)); hw=cnt*pitch/2; c0=0 if k==0 else g.uniform(-.30,.30)*(k<K-2)
        t=(c-c0+.022*np.sin(phi+g.uniform(0,6))+.010*np.sin(phi*3+g.uniform(0,6))+hw)/pitch; i=np.floor(t); f=t-i; inside=(i>=0)&(i<cnt)
        prof=np.sqrt(np.clip(1-(2*f-1)**2,0,1)); tw=phi*np.sqrt(np.clip(1-c*c,.02,1))/pitch
        ply=.5+.5*np.cos((tw*.92+(f-.5)*1.25+i*.37)*2*math.pi)
        e=np.minimum(t,cnt-t)*pitch; sh=np.where(e<0,smooth(-.01,.085,-e),1); col*=(.30+.70*sh)[...,None]
        hue=1+.09*np.sin(i*12.99+k*4.1); s0=.10+.62*prof**1.5+.34*(ply-.35)*prof; sc=np.clip(s0,0,1)[...,None]
        cc=dark*(1-sc)+base*(hue[...,None]*sc); cc=cc+(lite-cc)*(np.clip(ply*prof**3-.55,0,1)*.75)[...,None]
        col=np.where(inside[...,None],cc,col)
    th=np.arctan2(Y,X); fib=nd.map_coordinates(w,[(Y*330+400)%1000,(X*330+400)%1000],order=1,mode='wrap'); col*=(1+.13*fib)[...,None]
    r=np.sqrt(r2); edge=smooth(1.0,.93,r); col*=(.55+.45*smooth(1.0,.62,r))[...,None]
    # 轮廓外的一圈绒毛
    hair=np.zeros((N,N))
    for _ in range(230):
        a=g.uniform(0,2*math.pi); L=g.uniform(.008,.046); b=a+g.choice([-1,1])*g.uniform(.05,.16); q0=np.array([math.cos(a),math.sin(a)])*.985; q1=np.array([math.cos(b),math.sin(b)])*(1+L)
        for s in np.linspace(0,1,40):
            m=math.sin(s*math.pi)*.012; p=(q0+(q1-q0)*s)*(1+m); px,py=N/2+p[0]*R,N/2-p[1]*R
            if 0<=px<N-1 and 0<=py<N-1: hair[int(py),int(px)]=max(hair[int(py),int(px)],.75*(1-s*.8))
    hair=np.clip(G(hair,.75)*1.7,0,.62); a=np.maximum(edge,hair); col=np.where((edge<.5)[...,None],col*edge[...,None]+np.array([.62,.08,.10])*(1-edge)[...,None],col)
    out=np.dstack([np.clip(col,0,1),a]); im=Image.fromarray((out*255+.5).astype(np.uint8),'RGBA').resize((n,n),Image.LANCZOS)
    save(im,'ui_yarn.webp',q); bg=Image.new('RGBA',im.size,(26,35,80,255)); bg.alpha_composite(im); bg.resize((n*2,n*2)).save(TMP+'a_yarn.png')

# ---------- 抠像：背景是已知的平滑灰底，按 (I-B)·(F-B) 求透明度 ----------
def bgfit(I,ring=.055):
    h,w,_=I.shape; y,x=np.mgrid[0:h,0:w]; x=x/w-.5; y=y/h-.5; m=(np.abs(x)>.5-ring)|(np.abs(y)>.5-ring); med=np.median(I[m],0); m&=np.abs(I-med).max(-1)<.09
    A=np.stack([np.ones_like(x),x,y,x*x,y*y,x*y],-1); c,*_=np.linalg.lstsq(A[m],I[m],rcond=None); return A@c
def matte(I,shadow=False,thr=.05,grow=11):
    B=bgfit(I); BB=B
    if shadow: k=np.clip((I*B).sum(-1)/(B*B).sum(-1),.35,1)[...,None]; BB=B*k
    d=I-BB; ch=d-d.mean(-1,keepdims=True); D=np.sqrt((d**2).mean(-1)+2.2*(ch**2).mean(-1)); D=G(D,1.1)
    s=D>thr; s=nd.binary_opening(s,iterations=2); s=nd.binary_closing(s,iterations=5); s=nd.binary_fill_holes(s); lab,n=nd.label(s)
    if n>1: sz=nd.sum(s,lab,range(1,n+1)); s=np.isin(lab,[i+1 for i,v in enumerate(sz) if v>sz.max()*.02])
    F0=nd.binary_erosion(s,iterations=6); U=nd.binary_dilation(s,iterations=grow)&~F0
    w=G(F0.astype(np.float32),7)+1e-6; F=G3(I*F0[...,None],7)/w[...,None]; far=w<.02
    if far.any(): ix=nd.distance_transform_edt(~F0,return_distances=False,return_indices=True); F=np.where(far[...,None],G3(I,2)[ix[0],ix[1]],F)
    v=F-BB; a=((I-BB)*v).sum(-1)/np.maximum((v*v).sum(-1),1e-4); a=np.where(F0,1,np.where(U,np.clip((a-.06)/.86,0,1),0)); 
    C=np.where((a>.02)[...,None],(I-(1-a[...,None])*BB)/np.maximum(a,.12)[...,None],F); m=smooth(.95,.4,a)[...,None]*.8; C=C*(1-m)+F*m; return np.dstack([np.clip(C,0,1),a]).astype(np.float32)
def fit(S,w,h=None,pad=3,crop=True):
    """预乘后缩放到 w*h 的格子里，返回 RGBA 图"""
    h=h or w; a=S[...,3]
    if crop: ys,xs=np.where(a>.08); S=S[max(0,ys.min()-6):ys.max()+7,max(0,xs.min()-6):xs.max()+7]
    H,W=S.shape[:2]; k=min((w-2*pad)/W,(h-2*pad)/H); nw,nh=max(1,round(W*k)),max(1,round(H*k)); P=S.copy(); P[...,:3]*=P[...,3:]
    P=np.stack([np.asarray(Image.fromarray(P[...,i]).resize((nw,nh),Image.LANCZOS)) for i in range(4)],-1); P=np.clip(P,0,1); a=P[...,3:]; P[...,:3]=np.clip(P[...,:3]/np.maximum(a,1e-3),0,1); return P
def bleed(A):
    """透明处填上邻近颜色，压缩时边缘不发黑"""
    a=A[...,3]; m=a>.25; ix=nd.distance_transform_edt(~m,return_distances=False,return_indices=True); C=A[...,:3][ix[0],ix[1]]; r=A.copy(); r[...,:3]=np.where((a<=.25)[...,None],C*.7+A[...,:3]*.3*(a[...,None]>0)+C*.3*(a[...,None]<=0),A[...,:3]); return r
def pack(sp,W):
    """按高度排架子"""
    pos={}; x=y=rowh=0
    for k,s in sorted(sp.items(),key=lambda t:-t[1].shape[0]):
        h,w=s.shape[:2]
        if x+w>W: x=0; y+=rowh+2; rowh=0
        pos[k]=(x,y,w,h); x+=w+2; rowh=max(rowh,h)
    H=y+rowh; A=np.zeros((H,W,4),np.float32)
    for k,(x,y,w,h) in pos.items(): A[y:y+h,x:x+w]=sp[k]
    return A,pos
def atlas(sp,W,name,q,aq):
    A,pos=pack(sp,W); A=bleed(A); im=Image.fromarray((A*255+.5).astype(np.uint8),'RGBA'); save(im,name,q,aq)
    im=Image.open(OUT+name).convert('RGBA')
    for n,c in (('dark',(26,35,80,255)),('cream',(247,232,205,255))): bg=Image.new('RGBA',im.size,c); bg.alpha_composite(im); bg.convert('RGB').save(TMP+f'{name[:-5]}_{n}.png')
    return {'w':W,'h':A.shape[0],'s':pos}

def art(q=74,aq=60):
    sp={}; ids='sheep_tangyuan,sheep_dumpling,sheep_orange,sheep_snow,sheep_lantern,sheep_cotton,sheep_stone,sheep_dance,sheep_lamp,sheep_cloud,sheep_hill'.split(',')
    for k in ids: sp[k]=fit(matte(load(f'assets-src/ai/img/{k}_1.png')),176)
    sp['nian']=fit(matte(load('assets-src/ai/img/nian_1.png')),168); sp['cracker']=fit(matte(load('assets-src/ai/img/cracker_1.png')),110,168); sp['candle']=fit(matte(load('assets-src/ai/img/candle_1.png')),110,176)
    H=load('assets-src/concept/hero1_1.png'); 
    def feet(S,y0): # 去掉脚下的灰影：底部只留暖色
        h=S.shape[0]; y=np.arange(h)[:,None]; sat=(S[...,:3].max(-1)-S[...,:3].min(-1))/np.maximum(S[...,:3].max(-1),.02); L=S[...,:3].max(-1); k=smooth(.20,.36,G(sat,2)); leg=nd.binary_opening((S[...,3]>.5)&(k>.5),iterations=9); leg=G(nd.binary_dilation(leg,iterations=4).astype(np.float32),1.2); S=S.copy(); S[...,3]*=np.where(y>y0,np.clip(leg*1.6,0,1),1); return S
    sp['hero']=fit(feet(matte(H[190:960,0:660],True),640),216); sp['run']=fit(feet(matte(H[190:960,690:1350],True),640)[:,::-1],216,200)
    return atlas(sp,1060,'ui_art.webp',q,aq)

# ---------- 绣花：红毡上的金线和米白毛毡，用绿通道分离 ----------
def key_red(I,x0,y0,x1,y1,lo=.20,hi=.42,fill=0):
    c=I[y0:y1,x0:x1]; g=c[...,1]; a=smooth(lo,hi,G(g,.6))
    if fill: s=nd.binary_closing(a>.5,iterations=fill); s=nd.binary_fill_holes(s); a=np.maximum(a,smooth(.3,.8,G(s.astype(np.float32),1.4)))
    red=np.array([.62,.05,.07]); C=np.where((a>.05)[...,None],(c-(1-a[...,None])*red)/np.maximum(a,.3)[...,None],c); return np.dstack([np.clip(C,0,1),a]).astype(np.float32)
def key_cream(I,x0,y0,x1,y1,fill=0):
    c=I[y0:y1,x0:x1]; mx=c.max(-1); mn=c.min(-1); sat=(mx-mn)/np.maximum(mx,.01); a=smooth(.27,.52,G(sat,.7))
    if fill: s=nd.binary_closing(a>.5,iterations=fill); s=nd.binary_fill_holes(s); a=np.maximum(a,smooth(.3,.8,G(s.astype(np.float32),1.2)))
    b=np.array([.955,.90,.81]); C=np.where((a>.05)[...,None],(c-(1-a[...,None])*b)/np.maximum(a,.3)[...,None],c); return np.dstack([np.clip(C,0,1),a]).astype(np.float32)
def drop_small(S,keep=.02):
    lab,n=nd.label(S[...,3]>.35)
    if n>1: sz=nd.sum(S[...,3]>.35,lab,range(1,n+1)); ok=np.isin(lab,[i+1 for i,v in enumerate(sz) if v>=sz.max()*keep]); S=S.copy(); S[...,3]*=smooth(0,.5,G(nd.binary_dilation(ok,iterations=3).astype(np.float32),1))
    return S
def only(S,boxes,out=()):
    """只留下 boxes 里的部分、去掉 out 里的部分（0~1 相对坐标）"""
    h,w=S.shape[:2]; m=np.zeros((h,w),np.float32) if boxes else np.ones((h,w),np.float32)
    for p in boxes: m=np.maximum(m,poly(p,w,h))
    for p in out: m=m*(1-poly(p,w,h))
    S=S.copy(); S[...,3]*=m; return S
def poly(p,w,h):
    from PIL import ImageDraw
    im=Image.new('L',(w,h),0); ImageDraw.Draw(im).polygon([(x*w,y*h) for x,y in p],fill=255); return np.asarray(im,np.float32)/255
def whole(S,edge=0,box=None):
    """整块整块地留：碰到裁切边的、或大半落在 box 外面的都丢掉"""
    a=S[...,3]>.3; lab,n=nd.label(nd.binary_dilation(a,iterations=1)); h,w=a.shape; bad=set()
    if edge: r=np.zeros_like(a); r[:edge]=r[-edge:]=1; r[:,:edge]=r[:,-edge:]=1; bad|=set(np.unique(lab[r&(lab>0)]))
    if box: m=poly(box,w,h)<.5; o=nd.sum(m,lab,range(1,n+1)); t=nd.sum(lab>0,lab,range(1,n+1)); bad|={i+1 for i in range(n) if o[i]>t[i]*.25}
    S=S.copy(); S[...,3]*=~np.isin(lab,list(bad)); return S
def rehue(S,to):
    """金线换成别的颜色：保留明暗"""
    L=S[...,:3]@np.array([.35,.5,.15]); L=L/np.percentile(L[S[...,3]>.6],82); r=S.copy(); to=np.array(to); c=to*np.clip(L,0,1.05)[...,None]; hi=np.clip(L-1,0,1)[...,None]; r[...,:3]=np.clip(c+hi*.8,0,1); return r
def strand(W=120,H=46,D=31,ss=4):
    """一小段三股红毛线，横向无缝；界面沿曲线一片片贴"""
    w0,h0,d=W*ss,H*ss,D*ss/2; y,x=np.mgrid[0:h0,0:w0]; v=(y+.5-h0/2)/d; u=(x+.5)/w0; w=load('assets-src/ai/tex/tex_wool_1.png').mean(-1); w=(w-G(w,30)); w/=w.std()
    Z=np.full((h0,w0),-9.); T=np.zeros((h0,w0)); J=np.zeros((h0,w0)); rho=.50; r=.46
    for j in range(3):
        th=2*math.pi*(u+j/3); c=r*np.sin(th); z=r*np.cos(th); sl=np.sqrt(1+(r*np.cos(th)*2*math.pi*d/w0)**2); t=(v-c)/(rho*1.06*np.minimum(sl,1.25)); ins=np.abs(t)<1; zz=np.where(ins,z+rho*np.sqrt(np.clip(1-t*t,0,1)),-9); m=zz>Z; Z=np.where(m,zz,Z); T=np.where(m,t,T); J=np.where(m,j,J)
    a=(Z>-8).astype(float); hh=np.where(a>0,Z,-.6); hh=nd.gaussian_filter(hh,ss*.35,mode=['nearest','wrap']); gy=np.roll(hh,-1,0)-np.roll(hh,1,0); gx=np.roll(hh,-1,1)-np.roll(hh,1,1); k=d*.42
    # 股里的细纤维：顺着股的方向拉长的噪声
    def per(n,sx,sy,seed): g=np.random.default_rng(seed).normal(size=(h0,w0)); g=nd.gaussian_filter(g,(sy,sx),mode='wrap'); return g/g.std()
    sh=(T*.9*d).astype(int); fb=per(0,ss*5,ss*.42,3); ph=(np.arcsin(np.clip(T,-1,1))*d*.9); X=(x+ph*.8).astype(int)%w0; fib=fb[(y*1)%h0,X]
    N=np.stack([-gx*k,-gy*k,np.ones_like(gx)],-1); N/=np.linalg.norm(N,axis=-1,keepdims=True); L=np.array([-.25,-.66,.70]); L/=np.linalg.norm(L); lam=np.clip(N@L,0,1)
    ao=smooth(-.25,.75,hh)*.75+.25; lum=(.18+.95*lam)*ao*(1+.13*fib); base=np.array([.83,.115,.125]); dark=np.array([.26,.01,.035]); lite=np.array([1.,.42,.34])
    q=np.clip(lum,0,1)[...,None]; col=dark*(1-q)+base*q; col=col+(lite-col)*(np.clip(lum-.72,0,1)*1.1)[...,None]
    hair=np.zeros((h0,w0)); g=np.random.default_rng(8)
    for _ in range(46):
        x0=g.uniform(0,w0); sg=g.choice([-1,1]); l=g.uniform(.25,.95)*d; dx=g.uniform(-1.3,1.3)*d
        for s in np.linspace(0,1,90): px=int(x0+dx*s)%w0; py=int(h0/2+sg*(d*.80+l*.62*math.sin(s*math.pi*.8))); hair[np.clip(py,0,h0-1),px]=max(hair[np.clip(py,0,h0-1),px],1-s*.7)
    hair=np.clip(nd.gaussian_filter(hair,ss*.36,mode=['nearest','wrap'])*2.6,0,.55); a=nd.gaussian_filter(a,ss*.5,mode=['nearest','wrap']); A=np.maximum(a,hair*(1-a)); col=np.where((a<.5)[...,None],np.array([.80,.13,.14]),col)
    P=np.dstack([col*A[...,None],A]).astype(np.float32); P=np.stack([np.asarray(Image.fromarray(P[...,i]).resize((W,H),Image.BOX)) for i in range(4)],-1); al=P[...,3:]; P[...,:3]=np.clip(P[...,:3]/np.maximum(al,1e-3),0,1); return np.concatenate([P,P[:,:10]],1)
def emb(q=80,aq=70):
    cb=load('assets-src/ai/flat/flat_cardback_1.png'); hb=load('assets-src/ai/flat/flat_hongbao_1.png'); fu=load('assets-src/ai/flat/flat_fu_1.png'); cd=load('assets-src/ai/flat/flat_card_1.png'); sp={}
    # 中央大礼花：去掉四周云纹的边角
    S=key_red(cb,288,384,576,724); B=[(.10,.09),(.42,.09),(.5,.0),(.58,.09),(.90,.09),(1,.30),(1,.50),(.79,.60),(.76,.72),(.76,.99),(.24,.99),(.24,.72),(.21,.60),(0,.50),(0,.30)]
    sp['burst']=fit(whole(S,0,B),240,290); sp['spark']=fit(whole(key_red(cb,168,176,306,304),2,[(.02,.0),(.98,.0),(.98,1),(.02,1)]),112)
    sp['cloud']=fit(drop_small(only(key_red(cb,146,262,716,404,fill=4),[],[[(.455,0),(.545,0),(.545,.105),(.52,.125),(.48,.125),(.455,.105)]]),.1),440,130)
    sp['curl']=fit(drop_small(only(key_red(hb,130,818,428,1082,fill=3),[],[[(0,0),(.012,0),(.012,1),(0,1)]]),.1),240)
    sp['curl2']=fit(drop_small(only(key_red(hb,132,246,348,472,fill=3),[],[[(.55,.45),(1,.45),(1,1),(.55,1)]]),.1),180)
    sp['flower']=fit(drop_small(only(key_red(fu,382,80,642,222),[[(.405,0),(.595,0),(1,.735),(1,1),(0,1),(0,.735)]]),.03),200,110)
    sp['vine']=fit(drop_small(key_cream(cd,228,92,652,232,fill=2),.02),330,120)
    # 小羊头：绿通道抠完再收一像素，免得在米白底上露红边
    S=key_red(cd,254,440,602,690,lo=.30,hi=.52,fill=14); S[...,3]=np.minimum(S[...,3],smooth(.35,.95,G(nd.binary_erosion(S[...,3]>.5,iterations=2).astype(np.float32),1.3))); sp['head']=fit(drop_small(S,.3),180,134)
    sp['knot']=fit(drop_small(only(key_red(cb,690,520,772,612),[[(.17,.08),(.97,.08),(.97,.92),(.17,.92)]]),.3),64)
    # 针脚：扑克牌边上的金线，另染一套红线和米白线
    g=[fit(drop_small(key_cream(cd,x,50,x+42,68),.5),44,18,pad=2) for x in (180,225,271,317)]
    for i,t in enumerate(g): sp[f'st_g{i}']=t; sp[f'st_r{i}']=rehue(t,[.80,.10,.12]); sp[f'st_c{i}']=rehue(t,[.99,.92,.80])
    sp['yarn']=strand()
    return atlas(sp,680,'ui_emb.webp',q,aq)

if __name__=='__main__':
    a=sys.argv[1:] or ['wool','yarn','art','emb']; J=TMP+'atlas.json'; at=json.load(open(J)) if os.path.exists(J) else {}
    if 'wool' in a: wool()
    if 'yarn' in a: yarn()
    if 'art' in a: at['art']=art()
    if 'emb' in a: at['emb']=emb()
    json.dump(at,open(J,'w'))
    if at:
        with open('src/ui/atlas.ts','w',encoding='utf-8',newline='\n') as f:
            f.write('/** 自动生成：python src/ui/build/ui_assets.py。界面图集坐标 [x, y, w, h] */\nexport interface Atlas { w: number; h: number; s: Record<string, [number, number, number, number]> }\n')
            for k,v in at.items(): f.write(f"export const {k.upper()}: Atlas = {{ w: {v['w']}, h: {v['h']}, s: {{ "+', '.join(f"{n}: [{', '.join(map(str,p))}]" for n,p in v['s'].items())+' } };\n')
