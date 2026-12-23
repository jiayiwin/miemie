# 主角「小未」：两步走
#   blender -b --factory-startup -P tools/blender/build_hero.py > logs/hero/build.log   几何、展 UV、烘焙 → build/hero/
#   python tools/blender/build_hero.py                                                   打包 → public/data/hero.{json,bin,webp,n.webp}
# 坐标：Blender 正面 +X、上 +Z；游戏 x=by, y=bz, z=bx（正面朝 +z）。源模型高 1，中心在原点。
import os, sys, math, json, struct
import numpy as np
SRC='assets-src/ai/hero/m_flb_1.glb'; TMP='build/hero'; OUT='public/data'
try: import bpy
except ImportError: bpy=None
# 部位编号（和 src/render/hero.ts 里的 PART 对应）
NONE,EARL,EARR,HORNL,HORNR,KNOT,BELL,TAIL,LEG0=0,1,2,3,4,5,6,7,8
GROUND=-.655           # 源坐标里的地面：身体最低点 -0.5，下面是腿
LEGS=[(-.165,.135),(.165,.135),(-.175,-.155),(.175,-.155)] # x,z：前左 前右 后左 后右（左 = x<0）
S1=1/(.5-GROUND)       # 归一化：连腿总高 = 1
BELLC=np.array([.007,-.213,.402]); BELLR=.056
TAIL0,TAILC,TAILR=np.array([0,-.065,-.385]),np.array([0,-.329,-.338]),.086; TEXIT=np.array([0,math.cos(math.radians(30)),-math.sin(math.radians(30))]) # 源模型的尾巴是颗光滑的球、还长在围巾上：扔掉，在围巾下面重做一个卷毛团
nrm=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)
def smoothstep(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)

def assemble(P,T,UV,N,part,lab,earM,earR):
    """零件 → 整只羊（两只耳朵、四条腿实例化），归一化坐标；返回去重后的顶点和索引"""
    V=[];Nn=[];U=[];Lb=[];Id=[];Tr=[];n=0
    def add(m,f,flip,inst,lean=(0,0)):
        nonlocal n
        t=T[m]; q0=P[t].reshape(-1,3); q=f(q0); nn=f(N[m].reshape(-1,3)+0.)-f(np.zeros((1,3))); up=np.maximum(q0[:,1]+.43,0); q=q+np.stack([up*lean[0],up*0,up*lean[1]],1); u=UV[m].reshape(-1,2); lb=np.repeat(lab[m],3)
        k=np.concatenate([np.round(q*2e5),np.round(nn*60),np.round(u*8192)],1).astype(np.int64); _,first,inv=np.unique(k,axis=0,return_index=True,return_inverse=True); tr=inv.reshape(-1,3)+n
        if flip: tr=tr[:,::-1]
        V.append(q[first]); Nn.append(nrm(nn[first])); U.append(u[first]); Lb.append(lb[first]); Id.append(np.full(len(first),inst)); Tr.append(tr); n+=len(first)
    add(part==0,lambda q:q,False,0)
    add(part==1,lambda q:q*[-1,1,1],True,EARL); add(part==1,lambda q:q,False,EARR); add(part==2,lambda q:q,False,BELL)
    for i,(lx,lz) in enumerate(LEGS): add(part==3,(lambda q,lx=lx,lz=lz:q*[-1 if lx<0 else 1,1,1]+[lx,0,lz]),lx<0,LEG0+i,(-math.copysign(.34,lx),-math.copysign(.30,lz)))
    add(part==4,lambda q:q,False,TAIL)
    V=(np.concatenate(V)-[0,GROUND,0])*S1; return V,np.concatenate(Nn),np.concatenate(U),np.concatenate(Lb),np.concatenate(Id),np.concatenate(Tr)

# ============================ Blender 部分 ============================
if bpy:
    import bmesh
    from mathutils import Vector, Matrix
    from mathutils.bvhtree import BVHTree
    from mathutils.kdtree import KDTree
    os.makedirs(TMP,exist_ok=True)
    DBG='--debug' in sys.argv
    b2g=lambda a:a[:,[1,2,0]]; g2b=lambda a:a[:,[2,0,1]]
    def activate(o):
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
    def mesh(name,G,F,col=None,smooth=True):
        """游戏坐标的顶点 + 三角形 → 物体"""
        me=bpy.data.meshes.new(name); me.from_pydata(g2b(np.asarray(G,np.float64)).tolist(),[],[list(map(int,f)) for f in F]); me.update()
        if smooth: me.shade_smooth()
        o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
        if col is not None: setcol(o,col)
        return o
    def setcol(o,col,name='Col'):
        a=o.data.color_attributes.get(name) or o.data.color_attributes.new(name,'FLOAT_COLOR','POINT'); c=np.ones((len(col),4),np.float32); c[:,:3]=np.clip(col,0,1)**2.2; a.data.foreach_set('color',c.ravel())
    def getco(o): a=np.empty(len(o.data.vertices)*3,np.float32); o.data.vertices.foreach_get('co',a); return b2g(a.reshape(-1,3)).astype(np.float64)
    def setco(o,G): o.data.vertices.foreach_set('co',g2b(np.asarray(G)).astype(np.float32).ravel()); o.data.update()
    def tris(o): me=o.data; me.calc_loop_triangles(); t=np.empty(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('vertices',t); return t.reshape(-1,3)
    def edges(o): e=np.empty(len(o.data.edges)*2,np.int32); o.data.edges.foreach_get('vertices',e); return e.reshape(-1,2)
    def dup(o,name): n=o.copy(); n.data=o.data.copy(); n.name=name; bpy.context.scene.collection.objects.link(n); return n
    def join(obs,name):
        bpy.ops.object.select_all(action='DESELECT')
        for o in obs: o.select_set(True)
        bpy.context.view_layer.objects.active=obs[0]; bpy.ops.object.join(); obs[0].name=name; return obs[0]
    def mod(o,kind,**k):
        activate(o); m=o.modifiers.new('m',kind)
        for a,b in k.items(): setattr(m,a,b)
        bpy.ops.object.modifier_apply(modifier='m')
    def comps(n,A):
        """边表 A 上的连通分量"""
        c=np.arange(n)
        while True:
            d_=c.copy(); np.minimum.at(d_,A[:,0],c[A[:,1]]); np.minimum.at(d_,A[:,1],c[A[:,0]]); d_=d_[d_]
            if (d_==c).all(): return c
            c=d_
    def voxel(o,size):
        """体素合并，再把里面的碎壳扔掉"""
        mod(o,'REMESH',mode='VOXEL',voxel_size=size,adaptivity=0,use_smooth_shade=True); E_=np.empty(len(o.data.edges)*2,np.int32); o.data.edges.foreach_get('vertices',E_); c=comps(len(o.data.vertices),E_.reshape(-1,2)); u,k=np.unique(c,return_counts=True); m=c!=u[k.argmax()]
        if m.any(): bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[bm.verts[i] for i in np.flatnonzero(m)],context='VERTS'); bm.to_mesh(o.data); bm.free()
    def majority(lab,E,n,it=2):
        for _ in range(it):
            k=lab.max()+1; H=np.zeros((n,k)); H[np.arange(n),lab]=1.2; np.add.at(H,(E[:,0],lab[E[:,1]]),1); np.add.at(H,(E[:,1],lab[E[:,0]]),1); lab=H.argmax(1)
        return lab
    def flood(seed,ok,E):
        lab=np.zeros(len(ok),bool); lab[seed]=True; lab&=ok
        while True:
            a=lab.copy(); a[E[lab[E[:,1]],0]]=True; a[E[lab[E[:,0]],1]]=True; a&=ok
            if (a==lab).all(): return lab
            lab=a
    def dilate(m,E,k=1):
        for _ in range(k): a=m.copy(); a[E[m[E[:,1]],0]]=True; a[E[m[E[:,0]],1]]=True; m=a
        return m

    # ---------- 1. 读源模型，按颜色和位置分部位 ----------
    WOOL,RING,FACE,EL,ER,HL,HR,KN,BOW,BE,TA=range(11)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(SRC)); hi=[o for o in bpy.context.scene.objects if o.type=='MESH'][0]; activate(hi)
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); hi.name='hi'
    bm=bmesh.new(); bm.from_mesh(hi.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5); bm.to_mesh(hi.data); bm.free()
    try: activate(hi); bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception: pass
    hi.data.shade_smooth()
    img=[i for i in bpy.data.images if i.size[0]>1000][0]; W=img.size[0]; px=np.empty(W*W*4,np.float32); img.pixels.foreach_get(px); tx=px.reshape(W//8,8,W//8,8,4).mean((1,3))[:,:,:3]; S=W//8; del px
    def vcol(o):
        me=o.data; n=len(me.loops); uv=np.empty(n*2,np.float32); me.uv_layers.active.data.foreach_get('uv',uv); uv=uv.reshape(-1,2); vi=np.empty(n,np.int32); me.loops.foreach_get('vertex_index',vi)
        c=tx[np.clip((uv[:,1]*S).astype(int),0,S-1),np.clip((uv[:,0]*S).astype(int),0,S-1)]; N=len(me.vertices); C=np.zeros((N,3)); k=np.zeros(N); np.add.at(C,vi,c); np.add.at(k,vi,1); return C/np.maximum(k,1)[:,None]
    G=getco(hi); E=edges(hi); C=vcol(hi); N=len(G); x,y,z=G.T; r,g,b=C.T; mx=C.max(1); mn=C.min(1); sat=(mx-mn)/np.maximum(mx,1e-5); gr=g/np.maximum(r,1e-4); bg=b/np.maximum(g,1e-4); ax=np.abs(x)
    red=(gr<.36)&(r>.2); gold=(sat>.6)&(gr>.52)&(bg<.62)
    lab=np.full(N,WOOL)
    lab[red&(y<.08)]=RING; lab[red&(y>.24)&(z>.15)&(ax<.16)]=BOW
    for L,s in ((HL,-1),(HR,1)):
        q=(np.hypot((y-.31)/.115,(z-.095)/.12)<1.02)&(x*s>.1)&gold; f=flood(np.flatnonzero(q)[np.argmax((x*s)[q])],q,E); lab[f]=L
        lab[(np.hypot(y-.3,z-.1)<.062)&(x*s>.17)&(lab==WOOL)]=L # 螺旋中心的暗处
    lab[(y>.375)&(np.hypot(x,z-.17)<.16)&(lab==WOOL)]=KN
    lab[(np.linalg.norm(G-TAIL0,axis=1)<.088)&~red]=TA
    pts=np.array([(0,-.07),(.1,-.06),(.155,-.042),(.205,.0),(.232,.05),(.226,.1),(.2,.135),(.16,.165),(.1,.186),(.05,.17),(0,.152)]); poly=np.concatenate([pts,(pts*[-1,1])[::-1]])
    def inpoly(px_,py_,P):
        c=np.zeros(len(px_),bool); j=len(P)-1
        for i in range(len(P)):
            a,b_=P[i],P[j]; m=((a[1]>py_)!=(b_[1]>py_))&(px_<(b_[0]-a[0])*(py_-a[1])/((b_[1]-a[1])+1e-12)+a[0]); c^=m; j=i
        return c
    lab[inpoly(x,y,poly)&(z>.2)&~red]=FACE
    lab=majority(lab,E,N,3)
    pink=(bg-gr>-.035)&(ax>.2)&(y>-.01)&(y<.25)&(z>.03)&(z<.28)&(lab==WOOL)
    for L,s in ((EL,-1),(ER,1)):
        ok=((pink&(x*s>.2))|((x*s>.345)&(y>.02)&(y<.24)&(z>.05)&(z<.24)))&(lab==WOOL); lab[flood(np.flatnonzero(ok)[np.argmax((x*s)[ok])],ok,E)]=L
    d=G-BELLC; bell=((np.linalg.norm(d,axis=1)<.074)&(z>.33)&(lab!=RING))|((np.hypot(x-.007,z-.39)<.022)&(y>-.18)&(y<-.12)&~red&(z>.35)); lab[bell]=BE
    lab=majority(lab,E,N,1)
    print('LABELS',{n:int((lab==i).sum()) for i,n in enumerate('WOOL RING FACE EL ER HL HR KN BOW BE TA'.split())})

    # ---------- 2. 改造高模：抹平嘴的浮雕，去掉和头粘在一起的耳朵、铃铛，用旁边的卷毛补洞 ----------
    face=lab==FACE; mouth=(np.hypot((x-.005)/.052,(y-.058)/.034)<1)&(z>.35); fit=face&~mouth&(np.hypot(x/.17,(y-.062)/.11)<1)
    def polyb(x,y): x=x/.2; y=(y-.06)/.2; return np.stack([x**i*y**j for i in range(6) for j in range(6-i)],1)
    A=polyb(x[fit],y[fit]); FC=np.linalg.solve(A.T@A+1e-6*np.eye(A.shape[1]),A.T@z[fit]); print('FACEFIT rms',np.sqrt(np.mean((A@FC-z[fit])**2)))
    k=np.clip((1-np.hypot((x-.005)/.052,(y-.058)/.034))/.18,0,1)*mouth; G[:,2]=np.where(mouth,z+(polyb(x,y)@FC-z)*k,z); setco(hi,G)
    C0=np.array([0,-.07,.02]) # 身体中心
    def solid_at(o,c):
        n=dup(o,o.name+'_s'); bm=bmesh.new(); bm.from_mesh(n.data); v=bm.verts.new(Vector((c[2],c[0],c[1])))
        for e in [e for e in bm.edges if e.is_boundary]: l=e.link_loops[0]; bm.faces.new((l.link_loop_next.vert,l.vert,v))
        bmesh.ops.triangulate(bm,faces=bm.faces); bm.to_mesh(n.data); bm.free(); return n
    tails=dilate(lab==TA,E,1); ears=dilate(np.isin(lab,(EL,ER)),E,2)&~np.isin(lab,(FACE,HL,HR,RING)); bells=dilate(lab==BE,E,2)&(lab!=RING)|(lab==BE)
    D=G-C0; rad=np.linalg.norm(D,axis=1); U=D/rad[:,None]
    def basis(u): return np.stack([u[:,0]**i*u[:,1]**j*u[:,2]**k for i in range(5) for j in range(5-i) for k in range(2) if i+j+k<=4],1)
    q=(lab==WOOL)&~dilate(ears|bells|np.isin(lab,(HL,HR,KN,BOW,TA)),E,2); A=basis(U[q]); SC=np.linalg.solve(A.T@A+1e-3*np.eye(A.shape[1]),A.T@rad[q]); Sf=lambda u:basis(u)@SC; print('BODYFIT rms',np.sqrt(np.mean((A@SC-rad[q])**2)))
    F=tris(hi)
    def cut(name,m):
        o=dup(hi,name); bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[bm.verts[i] for i in np.flatnonzero(m)],context='VERTS'); bm.to_mesh(o.data); bm.free(); return o
    hi2=cut('hi2',ears|bells|tails); print('HI2 verts',len(hi2.data.vertices))
    kd=KDTree(N)
    for i,u in enumerate(U): kd.insert(u,i)
    kd.balance()
    def patch(name,hole,deg,kinds=(WOOL,)):
        """把旁边的卷毛绕竖轴转 deg 度，盖到 hole 上；边缘往里沉"""
        a=math.radians(deg); c,s=math.cos(a),math.sin(a); u2=np.stack([U[:,0]*c+U[:,2]*s,U[:,1],-U[:,0]*s+U[:,2]*c],1); R=rad/Sf(U)*Sf(u2)
        big=dilate(hole,E,5); src=np.isin(lab,kinds)&~ears&~bells&~tails; keep=np.zeros(N,bool); near=np.array([kd.find(u)[1] for u in u2[src]]); keep[src]=big[near]
        keep=majority(keep.astype(int),E,N,2).astype(bool)&src; inner=keep.copy(); depth=np.zeros(N)
        for i in range(4): inner=~dilate(~inner,E,1); depth+=inner
        R=R-(1-np.minimum(depth/3,1))*.03+.004; o=cut(name,~keep); P=C0+u2*R[:,None]; setco(o,P[keep]); print('PATCH',name,keep.sum()); LP.append(P[keep]); LL.append(lab[keep]); return o
    LP=[G[lab!=TA]]; LL=[np.where(np.isin(lab,(EL,ER,BE)),WOOL,lab)[lab!=TA]]
    pats=[patch('patL',ears&(x<0),43),patch('patR',ears&(x>0),-43),patch('patB',bells,-33,(WOOL,RING)),patch('patT',tails,31,(WOOL,RING))]
    def pom(az,el,span,wrap,pole):
        """尾巴：身上一圆片卷毛（朝 az、el 方向，张角 span）按弧长包到小球上，包过 wrap 弧度；花纹、起伏、贴图都和身上一样"""
        fr=lambda u:(u,nrm(np.cross([0,1,0],u)),np.cross(u,nrm(np.cross([0,1,0],u)))); a,e=math.radians(az),math.radians(el); u0,e1,e2=fr(np.array([math.sin(a)*math.cos(e),math.sin(e),math.cos(a)*math.cos(e)])); p0,f1,f2=fr(nrm(np.array(pole,float)))
        t=np.arccos(np.clip(U@u0,-1,1)); m=(lab==WOOL)&~ears&~bells&~tails&(t<span); o=cut('tail_hi',~m); ph=np.arctan2(U@e2,U@e1)[m]; th=t[m]/span*wrap; k=TAILR*wrap/(span*np.median(rad[m])); print('POM 卷毛缩放',k,'顶点',m.sum())
        D=np.cos(th)[:,None]*p0+np.sin(th)[:,None]*(np.cos(ph)[:,None]*f1+np.sin(ph)[:,None]*f2); q=np.linalg.norm(D*TAILR-TEXIT*TAILR,axis=1); R=TAILR+(rad[m]-Sf(U[m]))*k*1.2*(1-.6*np.exp(-(q/.020)**2))+.013*np.exp(-((q-.021)/.011)**2) # 棉线出口周围的毛鼓起一圈，把线根抱住
        P=TAILC+D*R[:,None]; setco(o,P); return o,P
    tl,P=pom(180,42,.60,2.35,(0,.32,-.95)); LP.append(P); LL.append(np.full(len(P),TA)); LP=np.concatenate(LP); LL=np.concatenate(LL)
    def solid(o):
        """补成封闭体，体素合并用"""
        n=dup(o,o.name+'_s'); bm=bmesh.new(); bm.from_mesh(n.data); bd=[e for e in bm.edges if e.is_boundary]
        if o is hi2: bmesh.ops.holes_fill(bm,edges=bd,sides=0)
        else:
            c=bm.verts.new(Vector((C0[2],C0[0],C0[1])))
            for e in bd:
                l=e.link_loops[0]; bm.faces.new((l.link_loop_next.vert,l.vert,c))
        bmesh.ops.triangulate(bm,faces=bm.faces); bm.to_mesh(n.data); bm.free(); return n
    uni=join([solid(hi2)]+[solid(p) for p in pats]+[solid_at(tl,TAILC)],'uni'); voxel(uni,.0042); print('UNION verts',len(uni.data.vertices))

    # ---------- 3. 新做的零件：耳朵、铃铛、腿、尾巴上的引线 ----------
    def tube(rows,seg,cap=True):
        """rows: 每圈 seg 个点的列表 → 顶点、三角形；首尾封口"""
        P=np.concatenate(rows); F=[]; n=len(rows)
        for j in range(n-1):
            for i in range(seg): a=j*seg+i; b=j*seg+(i+1)%seg; F+=[(a,b,a+seg),(b,b+seg,a+seg)]
        if cap:
            P=np.concatenate([P,rows[0].mean(0)[None],rows[-1].mean(0)[None]]); a=len(P)-2
            for i in range(seg): F+=[(a,(i+1)%seg,i),(a+1,(n-1)*seg+i,(n-1)*seg+(i+1)%seg)]
        return P,F
    EAR_L=.262; EAR_W=.073
    def ear_local(nt,nv):
        """耳朵自身坐标：x 沿长度，y 宽度，z 厚度（+z 是朝前的内侧）。返回点、面、颜色"""
        rows=[]; col=[]
        for t in 1-(1-np.linspace(0,1,nt))**1.25*1.0:
            t=min(max(t,.0),.995); w=EAR_W*(.40+.60*smoothstep(.02,.58,t))*math.sqrt(max(1e-4,1-max(0,(t-.60)/.40)**2.3)); th=.0165*(1.25-.45*t)*math.sqrt(max(1e-4,1-max(0,(t-.75)/.25)**2)); a=np.linspace(0,2*math.pi,nv,endpoint=False)
            v=np.cos(a); q=np.sign(np.sin(a))*np.abs(np.sin(a))**.8; X=np.full(nv,t*EAR_L); Y=v*w; Z=q*th+.030*(np.abs(v)**2.2)*(w/EAR_W)-.034*(t-.35)**2*2.2-.010
            rows.append(np.stack([X,Y,Z],1)); inn=smoothstep(-.1,.75,np.sin(a))*(1-np.abs(v)**3); pk=inn*(.55+.45*smoothstep(1,.3,t))
            c=np.array([.975,.800,.680])*(1-pk[:,None])+np.array([.955,.555,.495])*pk[:,None]; c=c*(1-.16*smoothstep(.32,0,t)); rim=np.abs(v)**6; c=c+(np.array([1,.84,.72])-c)*(rim*.5)[:,None]; col.append(c)
        P,F=tube(rows,nv); C_=np.concatenate(col+[col[0].mean(0)[None],col[-1].mean(0)[None]]); return P,F,C_
    def ear_frame(sg):
        a=nrm(np.array([.80,-.56,.06])); n=np.array([.10,-.22,.96]); n=nrm(n-a*(n@a)); w=np.cross(n,a); M=np.stack([a,w,n],1); r=np.array([.222,.200,.140])
        if sg<0: M=np.diag([-1,1,1])@M; r=r*[-1,1,1]
        return M,r
    def ear(name,nt,nv,sg):
        P,F,C_=ear_local(nt,nv); M,r=ear_frame(sg); F=[(f[0],f[2],f[1]) for f in F] if sg<0 else F; o=mesh(name,P@M.T+r,F,C_); activate(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); return o
    ear_hi=ear('ear_hi',64,48,1); ear_lo=ear('ear_lo',10,12,1)
    BC=np.array([.007,-.221,.420]); BR=.059; BP=np.array([.007,-.137,.400]) # 铃铛球心、半径、挂点（挂环往后仰，扣进围巾底边）
    def bell_obj(name,nl,na,hi_):
        rows=[]; col=[]; th=np.linspace(.0,math.pi,nl)
        if not hi_: th=np.array([.0,.40,.80,1.16,1.40,1.50,1.64,1.74,2.04,2.42,2.80,math.pi]); 
        for t in th:
            y_=math.cos(t); r_=math.sin(t); band=math.exp(-((t-1.57)/.085)**4); R=BR*(1+.10*band); a=np.linspace(0,2*math.pi,na,endpoint=False); P=np.stack([np.sin(a)*r_*R,np.full(na,y_*BR*.97),np.cos(a)*r_*R],1)
            c=np.tile(np.array([.93,.66,.20]),(na,1))*(1-.35*math.exp(-((abs(t-1.57)-.12)/.035)**2)); slot=(np.abs(P[:,0])<.0052)&(y_<-.28)|(np.hypot(P[:,0],P[:,1]+.018)<.0125)&(P[:,2]>0)|(np.abs(P[:,2])<.0052)&(y_<-.45); c[slot]=[.10,.045,.02]
            rows.append(P); col.append(c)
        rows[0]=rows[0]*[0,1,0]+0; P,F=tube(rows,na,True); C_=np.concatenate(col+[col[0].mean(0)[None],col[-1].mean(0)[None]])
        # 挂环：竖着的圆环 + 短颈
        def ring(R,r,n1,n2,c,flat):
            U_=np.linspace(0,2*math.pi,n1,endpoint=False); V_=np.linspace(0,2*math.pi,n2,endpoint=False); Q=[];T=[]
            for i,u in enumerate(U_):
                for v in V_: k=R+r*math.cos(v); Q.append((k*math.sin(u),k*math.cos(u),r*math.sin(v)) if not flat else (k*math.sin(u),r*math.sin(v),k*math.cos(u)))
            for i in range(n1):
                for j in range(n2): a=i*n2+j; b=i*n2+(j+1)%n2; e=((i+1)%n1)*n2+j; d_=((i+1)%n1)*n2+(j+1)%n2; T+=[(a,b,e),(b,d_,e)]
            return np.array(Q)+c,T
        Q,T=ring(.0165,.0052,*( (24,12) if hi_ else (10,5)),np.array([0,.0165,0]),False); cl,sl=math.cos(.62),math.sin(.62); Q=np.stack([Q[:,0],Q[:,1]*cl+Q[:,2]*sl+BR-.0035,-Q[:,1]*sl+Q[:,2]*cl],1); n0=len(P); P=np.concatenate([P,Q]); F=F+[(a+n0,b+n0,c+n0) for a,b,c in T]; C_=np.concatenate([C_,np.tile([.80,.52,.14],(len(Q),1))])
        o=mesh(name,P+BC,F,C_); activate(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); return o
    bell_hi=bell_obj('bell_hi',72,64,True); bell_lo=bell_obj('bell_lo',12,18,False)
    # 腿：一圈圈小卷毛球 + 两瓣棕色蹄子
    def ico(c,r,sub=3):
        bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=sub,radius=1); P=np.array([v.co[:] for v in bm.verts]); F=[[v.index for v in f.verts] for f in bm.faces]; bm.free(); return P*np.asarray(r)+c,F
    def merge(L):
        P=[];F=[];n=0
        for p_,f in L: P.append(p_); F+=[[i+n for i in q] for q in f]; n+=len(p_)
        return np.concatenate(P),F
    # 腿上的卷毛：把身体侧面的一块卷毛卷成筒，花纹和贴图都跟身体一致
    AZ=np.degrees(np.arctan2(U[:,0],U[:,2])); LY=lambda y_:-.355+(y_+.150)*.93 # 身体高度 → 腿上高度
    def leg_r(Y): return .0575+.018*smoothstep(-.48,-.38,Y)-.034*smoothstep(-.35,-.26,Y)+.0085*np.exp(-((Y+.535)/.028)**2)-.012*smoothstep(-.545,-.575,Y)
    def leg_wool(az0,span,yt,yb):
        m=(lab==WOOL)&~ears&~bells&(AZ>az0-3)&(AZ<az0+span*1.09)&(y<yt)&(y>yb); o=cut('leg_wool',~m); th=(AZ[m]-az0)/span*2*math.pi-math.pi/2; Y=LY(y[m]); Y=Y+np.maximum(Y+.43,0)*1.35; edge=smoothstep(yb,yb+.025,y[m])*smoothstep(yt,yt-.02,y[m]); lap=smoothstep(span*1.09,span*.97,AZ[m]-az0)*smoothstep(-3,2,AZ[m]-az0)
        R=leg_r(Y)+(rad[m]-Sf(U[m]))*.80-.018*(1-edge)-.022*(1-lap); setco(o,np.stack([np.sin(th)*R,Y,np.cos(th)*R],1)); return o
    lw=leg_wool(62,64,-.150,-.388)
    toe=[ico(np.array([sx*.0205,-.612,.006]),(.0365,.050,.054)) for sx in(-1,1)]+[ico(np.array([0,-.602,-.016]),(.049,.048,.036))]; lh=mesh('leg_hoof',*merge(toe)); P=getco(lh); P[:,1]=np.maximum(P[:,1],GROUND+.004*np.clip(1-np.hypot(P[:,0]/.05,P[:,2]/.055),0,1)*0); setco(lh,P); voxel(lh,.0032); mod(lh,'SMOOTH',factor=.5,iterations=4); P=getco(lh)
    setcol(lh,np.array([.54,.335,.215])*(1-.35*np.exp(-(P[:,0]/.007)**2)*(P[:,2]>.0))[:,None]*(.86+.28*smoothstep(GROUND,-.57,P[:,1]))[:,None])
    core=mesh('core',*ico(np.array([0,-.46,0]),(.053,.108,.053))); leg_lo=join([solid_at(lw,(0,-.42,0)),dup(lh,'b'),core],'leg_lo'); voxel(leg_lo,.0036)
    # 引线
    FLEN,FIN=.8*2*TAILR,.026; TE=FIN/(FLEN+FIN) # 露在外面的长度 = 毛团直径的 0.8 倍；另有一截埋在毛里（t < TE）
    def fcurve(n=400):
        """线的走向：从毛团顶上偏后处冒出来，左弯一下、右弯一下，线头笔直朝上，停在围巾结下面一点（碰到围巾就会看成是围巾吊着个球）"""
        t=np.linspace(0,1,n); b=np.radians(30)*(1-smoothstep(.1,.50,t))+np.radians(5)*smoothstep(.1,.6,t); g=.55*np.cos(1.5*np.pi*np.clip((t-TE)/(1-TE),0,1))*smoothstep(0,TE,t); D_=np.stack([np.sin(g),np.cos(b)*np.cos(g),-np.sin(b)*np.cos(g)],1); ds=(FLEN+FIN)/(n-1); root=TAILC+(TAILR-FIN)*TEXIT-[.0072,0,0]; return t,root+np.concatenate([np.zeros((1,3)),np.cumsum((D_[1:]+D_[:-1])/2*ds,0)]),D_
    FT_,FP_,FD_=fcurve()
    def fuse(name,ts,nv,r):
        rows=[]; col=[]; RED=np.array([216,31,40])/255 # 和毛线球一个红
        for t in ts:
            c=np.array([np.interp(t,FT_,FP_[:,k]) for k in range(3)]); d_=nrm(np.array([np.interp(t,FT_,FD_[:,k]) for k in range(3)])); sx=nrm(np.cross(d_,[0,0,1.])); uy=np.cross(sx,d_); a=np.linspace(0,2*math.pi,nv,endpoint=False); lobe=.5+.5*np.cos(3*(a-t*10.5)); tw=(.86+.20*np.sqrt(lobe)) if nv>8 else np.ones(nv)*.99; tw=tw*(1+.10*smoothstep(.80,.95,t))*math.sqrt(max(.04,1-max(0,(t-.95)/.05)**2*.8)) # 三股拧成的棉线，线头圆一点、略粗
            rows.append(c+(np.cos(a)*tw)[:,None]*sx*r+(np.sin(a)*tw)[:,None]*uy*r); k=smoothstep(.88,.98,t); col.append((RED*(1-k)+np.array([.52,.17,.12])*k)*(.54+.52*np.sqrt(lobe))[:,None]*(1-.30*(1-smoothstep(TE,TE+.13,t)))) # 梢头红褐，根部压暗一点，像从毛里长出来
        P,F=tube(rows,nv); o=mesh(name,P,F,np.concatenate(col+[col[0].mean(0)[None],col[-1].mean(0)[None]])); activate(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); return o
    fuse_hi=fuse('fuse_hi',np.linspace(0,1,110),30,.0135); fuse_lo=fuse('fuse_lo',(0,.13,.22,.31,.40,.49,.58,.67,.76,.86,.955,1),6,.0135); FT=FP_[-1]; FR=FP_[int(TE*len(FP_))]; print('FUSE 根',FR,'尖',FT)

    # ---------- 4. 减面：分部位控制预算 ----------
    def kdof(P):
        k=KDTree(len(P))
        for i,q in enumerate(P): k.insert(q,i)
        k.balance(); return k
    kd3=kdof(LP)
    def labels(P): return LL[np.array([kd3.find(q)[1] for q in P])]
    low=uni; low.name='low'; mod(low,'TRIANGULATE')
    def part_decim(o,ids,target):
        P=getco(o); L=labels(P); T=tris(o); m=np.isin(L,ids); cur=int(m[T].all(1).sum())
        if cur<=target: return
        vg=o.vertex_groups.new(name='d'); vg.add([int(i) for i in np.flatnonzero(m)],1.0,'REPLACE'); ratio=(len(T)-(cur-target))/len(T)
        mod(o,'DECIMATE',ratio=ratio,vertex_group='d',vertex_group_factor=1000,use_collapse_triangulate=True); o.vertex_groups.clear(); L=labels(getco(o)); T=tris(o); print('DECIM',ids,cur,'->',int(np.isin(L,ids)[T].all(1).sum()),'total',len(T))
    mod(low,'DECIMATE',ratio=60000/len(tris(low)),use_collapse_triangulate=True)
    for ids,t in (((RING,),260),((FACE,),230),((HL,),260),((HR,),260),((BOW,),260),((KN,),380),((TA,),440)): part_decim(low,ids,t)
    T=tris(low); L=labels(getco(low)); other=int((~np.isin(L,(WOOL,))[T].all(1)).sum()); mod(leg_lo,'DECIMATE',ratio=1800/len(tris(leg_lo)),use_collapse_triangulate=True)
    for sg,t in ((1,222),(-1,112)): # 毛腿和蹄子分开减，蹄子留够面数才圆
        P=getco(leg_lo); m=(P[:,1]+.567)*sg>0; q=tris(leg_lo); cur=int(m[q].all(1).sum()); vg=leg_lo.vertex_groups.new(name='d'); vg.add([int(i) for i in np.flatnonzero(m)],1.0,'REPLACE'); mod(leg_lo,'DECIMATE',ratio=(len(q)-(cur-t))/len(q),vertex_group='d',vertex_group_factor=1000,use_collapse_triangulate=True); leg_lo.vertex_groups.clear()
    part_decim(low,(WOOL,),int(10980-2*len(tris(ear_lo))-len(tris(bell_lo))-4*len(tris(leg_lo))-len(tris(fuse_lo))-(len(T)-np.isin(L,(WOOL,))[T].all(1).sum())))
    # 围巾圈磨平一点：补洞拼起来的地方会翘出尖角
    P=getco(low); m=labels(P)==RING; E_=edges(low); P0=P.copy()
    for _ in range(3): a=np.zeros_like(P); k=np.zeros(len(P)); np.add.at(a,E_[:,0],P[E_[:,1]]); np.add.at(a,E_[:,1],P[E_[:,0]]); np.add.at(k,E_.ravel(),1); P[m]=(P*.4+a/k[:,None]*.6)[m]
    u=nrm((P-C0)*[1,0,1]); P[m]+=u[m]*((P0-P)*u).sum(1)[m].mean(); print('RING 磨平',np.abs(P-P0)[m].mean()); setco(low,P)
    print('LOW tris',len(tris(low)),'ear',len(tris(ear_lo)),'bell',len(tris(bell_lo)),'leg',len(tris(leg_lo)),'fuse',len(tris(fuse_lo)),'TOTAL',len(tris(low))+2*len(tris(ear_lo))+len(tris(bell_lo))+4*len(tris(leg_lo))+len(tris(fuse_lo)))
    if DBG: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(TMP+'/stage3.blend'))

    # ---------- 5. 分片、展 UV ----------
    def fadj(T):
        e=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); e.sort(1); f=np.tile(np.arange(len(T)),3); k=e[:,0].astype(np.int64)*10**7+e[:,1]; o=np.argsort(k,kind='stable'); k=k[o]; f=f[o]; m=k[1:]==k[:-1]; return np.stack([f[:-1][m],f[1:][m]],1)
    def tidy(ch,A,small):
        """多数票平滑 + 吃掉碎片"""
        n=len(ch); ch=majority(ch,A,n,3)
        for _ in range(6):
            c=comps(n,A[ch[A[:,0]]==ch[A[:,1]]]); u,cnt=np.unique(c,return_counts=True); sm=np.isin(c,u[cnt<small])
            if not sm.any(): break
            k=ch.max()+1; H=np.zeros((n,k))
            for a_,b_ in ((0,1),(1,0)): i=A[:,a_]; j=A[:,b_]; q=sm[i]&~sm[j]; np.add.at(H,(c[i[q]],ch[j[q]]),1)
            t=H[c]; g_=sm&(t.sum(1)>0); ch=np.where(g_,t.argmax(1),ch)
        return ch
    FACES={}
    def info(o,part):
        P=getco(o); T=tris(o); Q=P[T]; ce=Q.mean(1); fn=nrm(np.cross(Q[:,1]-Q[:,0],Q[:,2]-Q[:,0])); A=fadj(T); fs=fn.copy()
        for _ in range(4): t=fs.copy(); np.add.at(t,A[:,0],fs[A[:,1]]); np.add.at(t,A[:,1],fs[A[:,0]]); fs=nrm(t)
        return P,T,ce,fn,fs,A
    ang=lambda q,c,off=0:((np.degrees(np.arctan2(q[:,0]-c[0],q[:,2]-c[2]))+off)%360)
    # 身体
    P,T,ce,fn,fs,A=info(low,0); Lv=labels(P); L=np.array([np.bincount(Lv[f],minlength=11).argmax() for f in T]); L=majority(L,A,len(T),2); ch=np.zeros(len(T),int); de=np.ones(len(T))
    d=nrm(ce-C0); yr=-.055-.16*np.clip(ce[:,2],0,1); up=(L==WOOL)&(ce[:,1]>yr); lo_=(L==WOOL)&~up; az=ang(ce,C0)
    ch[L==FACE]=1; de[L==FACE]=1.95
    m=L==RING; ch[m]=2+(az[m]+45).astype(int)%360//90; de[m]=1.05
    for k,(hl,sg) in enumerate(((HL,-1),(HR,1))):
        m=L==hl; c=ce[m]-np.array([sg*.215,.31,.097]); o_=c[:,0]*sg; ch[m]=np.where((fs[m][:,0]*sg>.45)|(np.hypot(c[:,1],c[:,2])<.05)&(o_>0),6,np.where(c[:,2]>.0,7,8))+k*3; de[m]=1.2
    m=L==KN; c=ce[m]-np.array([0,.43,.165]); ch[m]=12+(ang(c,(0,0,0),45)//90).astype(int); de[m]=1.0
    m=L==BOW; ch[m]=np.where(fs[m][:,2]>.05,16,17); de[m]=1.35
    m=L==TA; c=nrm(ce[m]-TAILC); ch[m]=np.where(c@nrm(np.array([0,.32,-.95]))>.22,18,np.where(c[:,1]>0,19,20)); de[m]=1.15
    m=up; ch[m]=np.where(d[m][:,1]>.83,21,22+(((az[m]+25)%360)//51.5).astype(int)); de[m]=1.0
    m=lo_; ch[m]=np.where(d[m][:,1]<-.80,30,31+(((az[m]+36)%360)//72).astype(int)); de[m]=np.where(d[m][:,1]<-.80,.6,.92)
    ch=tidy(ch,A,14); fl=L.copy(); objs=[(low,ch,de,fl,0)]; base=40
    # 耳朵：正反两片；铃铛：前后两半 + 挂环；腿：前后两半、蹄子前后、蹄底；引线：两半
    EA=np.array([ear_frame(1)[0][:,2]]); P,T,ce,fn,fs,A=info(ear_lo,1); c=(ce-ear_frame(1)[1])@ear_frame(1)[0]; n_=fs@ear_frame(1)[0]; objs.append((ear_lo,base+(n_[:,2]>0).astype(int),np.full(len(T),1.15),np.full(len(T),20),1)); base+=2
    P,T,ce,fn,fs,A=info(bell_lo,2); lp=comps(len(T),A); big=lp==np.bincount(lp).argmax(); ch=np.where(big,np.where(ce[:,2]>BC[2],0,1),np.where(fn[:,2]>0,2,3)); objs.append((bell_lo,base+ch,np.full(len(T),1.1),np.full(len(T),21),2)); base+=4
    P,T,ce,fn,fs,A=info(leg_lo,3); hoof=ce[:,1]<-.572; ch=np.where(fs[:,1]<-.80,2,np.where(ce[:,2]>0,0,1))+np.where(hoof,3,0); ch=tidy(ch,A,5); objs.append((leg_lo,base+ch,np.where(ch==5,.6,1.15),np.where(hoof,23,22),3)); base+=6
    P,T,ce,fn,fs,A=info(fuse_lo,4); objs.append((fuse_lo,base+(fn[:,0]>0),np.full(len(T),1.2),np.full(len(T),24),4))
    cid=[];dn=[];fl=[];pt=[]
    for o,c,d_,f,k in objs: cid.append(c); dn.append(d_); fl.append(f); pt.append(np.full(len(c),k))
    allo=join([dup(o,'x%d'%k) for o,_,_,_,k in objs],'all'); allo.data.materials.clear(); cid=np.concatenate(cid); dn=np.concatenate(dn); fl=np.concatenate(fl); pt=np.concatenate(pt)
    T=np.empty(len(allo.data.polygons)*3,np.int32); allo.data.polygons.foreach_get('vertices',T); T=T.reshape(-1,3); A=fadj(T); print('CHARTS',len(np.unique(cid)),'faces',len(T))
    while allo.data.uv_layers: allo.data.uv_layers.remove(allo.data.uv_layers[0])
    allo.data.uv_layers.new(name='uv'); allo.data.shade_smooth()
    bm=bmesh.new(); bm.from_mesh(allo.data); bm.faces.ensure_lookup_table()
    for e in bm.edges: e.seam=bool(len(e.link_faces)!=2 or cid[e.link_faces[0].index]!=cid[e.link_faces[1].index])
    bm.to_mesh(allo.data); bm.free(); activate(allo); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='ANGLE_BASED',margin=0.0)
    try: bpy.ops.uv.unwrap(method='MINIMUM_STRETCH',margin=0.0,iterations=40)
    except Exception as e: print('SLIM 不可用',e)
    bpy.ops.object.mode_set(mode='OBJECT')
    def getuv(o): u=np.empty(len(o.data.loops)*2,np.float32); o.data.uv_layers.active.data.foreach_get('uv',u); return u.reshape(-1,3,2).astype(np.float64)
    def setuv(o,u): o.data.uv_layers.active.data.foreach_set('uv',u.astype(np.float32).ravel()); o.data.update()
    UV=getuv(allo); P=getco(allo); Q=P[T]; a3=np.linalg.norm(np.cross(Q[:,1]-Q[:,0],Q[:,2]-Q[:,0]),axis=1)/2; c2=lambda u:((u[:,1,0]-u[:,0,0])*(u[:,2,1]-u[:,0,1])-(u[:,1,1]-u[:,0,1])*(u[:,2,0]-u[:,0,0]))/2
    isl=comps(len(T),A[cid[A[:,0]]==cid[A[:,1]]]); print('ISLANDS',len(np.unique(isl)))
    for i in np.unique(isl):
        m=isl==i; k=math.sqrt((a3[m]*dn[m]**2).sum()/max(np.abs(c2(UV[m])).sum(),1e-12)); c=UV[m].reshape(-1,2).mean(0); UV[m]=(UV[m]-c)*k*.2
    setuv(allo,UV); activate(allo); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True,rotate_method='ANY',scale=True,margin_method='FRACTION',margin=.0042,shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
    UV=getuv(allo); print('UV fill',np.abs(c2(UV)).sum(),'range',UV.min(),UV.max(),'texel/unit @1024',1024*math.sqrt(np.abs(c2(UV)).sum()/(a3*dn**2).sum()),'flips',int((c2(UV)<0).sum()))

    # ---------- 6. 烘焙：颜色、切线空间法线 ----------
    def emat(name,attr):
        m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); o_=t.nodes.new('ShaderNodeOutputMaterial'); e=t.nodes.new('ShaderNodeEmission'); t.links.new(e.outputs[0],o_.inputs[0])
        if attr: a=t.nodes.new('ShaderNodeAttribute'); a.attribute_name=attr; t.links.new(a.outputs[0],e.inputs[0])
        else: a=t.nodes.new('ShaderNodeTexImage'); a.image=img; t.links.new(a.outputs[0],e.inputs[0])
        return m
    mt,mv=emat('hi_tex',None),emat('hi_col','Col')
    back=dup(hi2,'back'); 
    uf=solid(hi2); voxel(uf,.006); uf.name='backing'; P=getco(uf); Nn=np.empty(len(uf.data.vertices)*3,np.float32); uf.data.vertices.foreach_get('normal',Nn); setco(uf,P-b2g(Nn.reshape(-1,3))*.004); setcol(uf,np.tile([.80,.63,.44],(len(P),1))); bpy.data.objects.remove(back)
    ml=emat('hi_lab','Lab')
    for o in [hi2]+pats+[tl]: Lq=labels(getco(o)); setcol(o,np.stack([np.isin(Lq,(WOOL,KN,TA)),Lq==FACE,np.isin(Lq,(RING,BOW))],1).astype(float),'Lab')
    for o,c in ((uf,(1,0,0)),(lw,(1,0,0)),(lh,(0,0,0))): setcol(o,np.tile(c,(len(o.data.vertices),1)).astype(float),'Lab')
    for o in [hi2]+pats+[lw,tl]: o.data.materials.clear(); o.data.materials.append(mt)
    for o in (uf,ear_hi,bell_hi,lh,fuse_hi): o.data.materials.clear(); o.data.materials.append(mv)
    SETS=[[hi2]+pats+[tl,uf],[ear_hi],[bell_hi],[lw,lh],[fuse_hi]]
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=4; sc.cycles.device='CPU'; sc.cycles.use_denoising=False; bk=sc.render.bake; bk.use_selected_to_active=True; bk.margin=0; bk.use_clear=True; bk.normal_space='TANGENT'; RES=2048
    for o in bpy.data.objects: o.hide_render=False
    res={}
    for k in range(5):
        o=dup(allo,'bake%d'%k); bm=bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[f for f in bm.faces if pt[f.index]!=k],context='FACES'); bm.to_mesh(o.data); bm.free()
        m=bpy.data.materials.new('lo%d'%k); m.use_nodes=True; o.data.materials.clear(); o.data.materials.append(m); nd=m.node_tree.nodes.new('ShaderNodeTexImage'); m.node_tree.nodes.active=nd
        for ty in ('EMIT','NORMAL')+(('LAB',) if k in(0,3) else ()):
            if ty=='LAB':
                for h in SETS[k]: h.data.materials[0]=ml
            im=bpy.data.images.new(f'{ty}{k}',RES,RES,alpha=True,float_buffer=True); im.colorspace_settings.name='Non-Color'; nd.image=im; bpy.ops.object.select_all(action='DESELECT')
            for h in SETS[k]: h.select_set(True)
            o.select_set(True); bpy.context.view_layer.objects.active=o; bk.cage_extrusion=.018 if k in(0,3) else .006; bk.max_ray_distance=.045 if k in(0,3) else .02; bpy.ops.object.bake(type='EMIT' if ty=='LAB' else ty)
            a=np.empty(RES*RES*4,np.float32); im.pixels.foreach_get(a); res[f'{ty}{k}']=a.reshape(RES,RES,4)[::-1].astype(np.float16); print('BAKED',ty,k,'cover',float((a[3::4]>.5).mean())); bpy.data.images.remove(im)
        bpy.data.objects.remove(o)

    # ---------- 7. 存中间结果，交给打包那一步 ----------
    allo.data.update(); NL=np.empty(len(allo.data.loops)*3,np.float32); allo.data.corner_normals.foreach_get('vector',NL); NL=b2g(NL.reshape(-1,3)).reshape(-1,3,3)
    M,r=ear_frame(1)
    np.savez(TMP+'/low.npz',P=getco(allo),T=T,UV=UV,N=NL,part=pt,lab=fl,earM=M,earR=r,FC=FC,C0=C0,fuseTip=FT,fuseRoot=FR,bellC=BC,bellP=BP,**res); print('DONE')
    V,Nn,U_,Lb,Id,Tr=assemble(getco(allo),T,UV,NL,pt,fl,M,r); bvh=BVHTree.FromPolygons([Vector(q) for q in V.tolist()],Tr.tolist()); i=np.arange(96)+.5; ph=np.arccos(1-2*i/96); th=math.pi*(1+5**.5)*i; DR=np.stack([np.cos(th)*np.sin(ph),np.sin(th)*np.sin(ph),np.cos(ph)],1); RB=.62; AO=np.empty(len(V)); cache={}; TI=Id[Tr[:,0]]; MV={EARL:.22,EARR:.22,BELL:.45,TAIL:.6} # 会甩来甩去的零件，在别处投的影子要淡，不然抬起来以后留个黑印
    for j,(q,m_) in enumerate(zip(V,Nn)):
        key=(*np.round(q,3),*np.round(m_,1))
        if key not in cache:
            w=DR@m_; o_=q+m_*.007; t=0; c=o_-np.array([0,-RB,0])
            for d_,wt in zip(DR,w):
                if wt<=.05: continue
                h=bvh.ray_cast(Vector(o_),Vector(d_),.42)
                if h[0] is not None: t+=wt*(1-.7*h[3]/.42)*(1 if TI[h[2]]==Id[j] else MV.get(int(TI[h[2]]),1)); continue
                b_=c@d_; disc=b_*b_-(c@c-RB*RB) # 脚下的球
                if b_<0 and disc>0: t+=wt*.55*max(0,1-(-b_-math.sqrt(disc))/.5)
            cache[key]=1-t/w[w>.05].sum()
        AO[j]=cache[key]
    np.savez(TMP+'/asm.npz',V=V,N=Nn,U=U_,L=Lb,I=Id,T=Tr,AO=AO); print('ASM verts',len(V),'tris',len(Tr),'AO',AO.min(),AO.mean())
    if DBG: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(TMP+'/stage6.blend'))
    sys.stdout.flush(); os._exit(0)

# ============================ 打包部分（普通 Python + PIL/scipy） ============================
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
os.makedirs(OUT,exist_ok=True)
d=np.load(TMP+'/low.npz'); P,T,UV,NL,part,lab=d['P'],d['T'],d['UV'],d['N'],d['part'],d['lab']; earM,earR,FC,C0=d['earM'],d['earR'],d['FC'],d['C0']
WOOL,RING,FACE,EL,ER,HL,HR,KN,BOW,BE,TA=range(11); EAR,BELL_,LEGW,HOOF,FUSE=20,21,22,23,24
RES=2048; UVi=UV.copy(); UVi[...,1]=1-UVi[...,1] # 图像坐标 v 向下
def raster():
    """每个贴图格子落在哪个三角形上 + 重心坐标"""
    tri=np.full((RES,RES),-1,np.int32); bar=np.zeros((RES,RES,2),np.float32)
    for i,q in enumerate(UVi*RES):
        x0,y0=np.floor(q.min(0)-.5).astype(int).clip(0,RES-1); x1,y1=np.ceil(q.max(0)+.5).astype(int).clip(0,RES-1); X,Y=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5); a,b,c=q; D=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(D)<1e-9: continue
        u=((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/D; v=((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/D; e=-.02; m=(u>=e)&(v>=e)&(u+v<=1-e); s=tri[y0:y1+1,x0:x1+1]; s[m]=i; t=bar[y0:y1+1,x0:x1+1]; t[m]=np.stack([u,v],-1)[m]
    return tri,bar
tri,bar=raster(); cov=tri>=0; ti=tri[cov]; bu=bar[cov]; Q=P[T[ti]]; pos=np.zeros((RES,RES,3),np.float32); pos[cov]=Q[:,0]*(1-bu.sum(1,keepdims=True))+Q[:,1]*bu[:,:1]+Q[:,2]*bu[:,1:]
pm=np.full((RES,RES),-1); pm[cov]=part[ti]; lm=np.full((RES,RES),-1); lm[cov]=lab[ti]
col=np.zeros((RES,RES,3),np.float32); nor=np.zeros((RES,RES,3),np.float32); nor[...]=(.5,.5,1)
for k in range(5): m=pm==k; col[m]=d[f'EMIT{k}'][m][:,:3]; nor[m]=d[f'NORMAL{k}'][m][:,:3]
srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,1e-9)**(1/2.4)-.055); col=srgb(np.clip(col,0,1))
lb=np.zeros((RES,RES,3),np.float32)
for k in (0,3): m=pm==k; lb[m]=d[f'LAB{k}'][m][:,:3]
bad=cov&((col.sum(2)<.01)|(nor.sum(2)<.2)); print('没烤到的格子',int(bad.sum()))
def fill(img,ok,it=40):
    """往外扩边，防止缩小以后接缝漏色"""
    idx=nd.distance_transform_edt(~ok,return_distances=False,return_indices=True); return img[idx[0],idx[1]]
okc=cov&~bad; col=fill(col,okc); nor=fill(nor,okc); lb=np.clip(fill(lb,okc),0,1); pf=fill(pos,cov); lf=fill(lm,cov); pf_=pf
# 嘴：抹掉画上去的笑，嘴由运行时的毛线来画
mk=(lf==FACE)&(np.hypot((pf[...,0]-.005)/.058,(pf[...,1]-.058)/.036)<1); ring=(lf==FACE)&~mk&(np.hypot((pf[...,0]-.005)/.085,(pf[...,1]-.058)/.055)<1); skin=np.median(col[ring],0); km=np.clip((1-np.hypot((pf[...,0]-.005)/.058,(pf[...,1]-.058)/.036))/.3,0,1)[...,None]*(lf==FACE)[...,None]
col=col*(1-km)+skin*km; nor=nor*(1-km)+np.array([.5,.5,1])*km
print('SKIN',skin)
# ---- 调色：按烤出来的部位做软蒙版。下半身的卷毛偏黄褐，拉回米白；腿跟身体一致 ----
r0=lb[...,2]>.5; r1=nd.binary_closing(r0,np.ones((3,3)),iterations=9)&(lf==RING); hole=r1&~r0; lb[hole]=(0,0,1) # 围巾圈线缝里露出来的小洞算作围巾
Lw,Lf,Lr=(lb[...,i:i+1] for i in range(3)); Y=pf[...,1]; TG=np.array([.960,.862,.735]); bodyT=lf<=TA; soft=lambda c:np.where(c>.9,.9+.1*np.tanh((c-.9)/.1),c)
for sel in (bodyT&(lf!=TA),lf==TA,np.isin(lf,(LEGW,HOOF))): # 尾巴的毛是从后脑勺借来的，单独对色
    m=sel&cov&(Lw[...,0]>.92); bins=np.linspace(Y[m].min(),Y[m].max()+1e-6,18 if sel[cov].sum()>4e5 else 3); mid=(bins[1:]+bins[:-1])/2; mean=np.array([col[m&(Y>=a)&(Y<b)].mean(0) if (m&(Y>=a)&(Y<b)).sum()>400 else [np.nan]*3 for a,b in zip(bins,bins[1:])]); ok=~np.isnan(mean[:,0]); G_=np.stack([np.interp(Y[sel],mid[ok],(TG[k]/mean[ok,k])) for k in range(3)],1); c=col[sel]*G_; l=c.mean(1,keepdims=True); c=soft(l+(c-l)*.94); col[sel]=col[sel]*(1-Lw[sel])+c*Lw[sel]
# 尾巴根部一圈暖色的暗：毛团和身体同色，全靠这圈阴影从背后看出是个球；棉线扎进毛里的地方也压一点
tp=pf-TAILC; dp=np.linalg.norm(tp,axis=-1)/TAILR; k_=np.where(lf==WOOL,.42*smoothstep(1.62,1.02,dp)*smoothstep(-.20,-.28,pf[...,2]),np.where(lf==TA,np.maximum(.34*smoothstep(.05,-.72,(tp@nrm(np.array([0,.32,-.95])))/TAILR),.42*smoothstep(.034,.013,np.linalg.norm(pf-d['fuseRoot'],axis=-1))),0))[...,None]; col*=1-k_*np.array([.82,1.,1.16])
# 脸：提亮、偏粉；腮红从橙红改成粉红
TS=np.array([.985,.822,.700]); c=col*(TS/skin); b_=np.clip((TS[1]/TS[0]-c[...,1]/np.maximum(c[...,0],.05)-.03)/.30,0,1)[...,None]*smoothstep(.3,.6,c[...,:1]); c=c*(1-b_)+(c*.82+np.array([1.,.52,.50])*.18+np.array([0,.0,.055]))*b_; w=Lf*bodyT[...,None]; col=col*(1-w)+soft(c)*w
# 围巾圈：去掉线缝里漏出来的白点
rw=(Lr[...,0]>.5)&bodyT; rg_=rw&~hole; k_=nd.gaussian_filter(rg_.astype(np.float32),7)+1e-4; bl=np.stack([nd.gaussian_filter(col[...,i]*rg_,7)/k_ for i in range(3)],-1); out_=nd.gaussian_filter((rw&(hole|(col[...,1]>bl[...,1]*1.35+.02)|(col[...,0]>bl[...,0]*1.32))).astype(np.float32),1.6)[...,None]*2.6; out_=np.clip(out_,0,1)*rw[...,None]; col=col*(1-out_)+bl*.92*out_; print('RING 均色',col[rw&cov].mean(0),'WOOL',col[(Lw[...,0]>.95)&cov].mean(0))
# 羊毛一缕一缕的走向：沿着卷毛的脊线把噪点拉成丝（线积分卷积），同时压进颜色和法线
rs=np.random.default_rng(56); gx,gy=(nd.gaussian_filter(a,2.5) for a in (nor[...,0]*2-1,1-nor[...,1]*2)); Jx,Jy,Jz=(nd.gaussian_filter(a,7) for a in (gx*gx,gx*gy,gy*gy)); th=.5*np.arctan2(2*Jy,Jx-Jz)+math.pi/2; DX,DY=np.cos(th).astype(np.float32),np.sin(th).astype(np.float32)
def lic(sig,L):
    n0=nd.gaussian_filter(rs.standard_normal((RES,RES)).astype(np.float32),sig,mode='wrap'); acc=n0.copy(); yy,xx=np.mgrid[0:RES,0:RES].astype(np.float32); wt=1.
    for sg in (1,-1):
        X,Y_=xx.copy(),yy.copy(); px_,py_=DX*sg,DY*sg
        for k in range(1,L+1):
            X+=px_*1.5; Y_+=py_*1.5; i=np.rint(Y_).astype(np.int32)%RES; j=np.rint(X).astype(np.int32)%RES; w=.5+.5*math.cos(math.pi*k/(L+1)); acc+=n0[i,j]*w; dx,dy=DX[i,j],DY[i,j]; f=np.where(dx*px_+dy*py_<0,-1,1); px_,py_=dx*f,dy*f; wt+=w/2
    acc-=nd.gaussian_filter(acc,12); return acc/acc.std()
st=np.clip(lic(1.0,15)*.80+lic(2.3,20)*.40,-2.4,2.4); w=Lw*(np.isin(lf,(WOOL,KN,TA,LEGW)))[...,None]; col=col*(1-w)+soft(col*(1+.105*st[...,None]+np.array([.0,-.006,-.016])*np.abs(st[...,None])))*w
hx=nd.sobel(st,1)/8; hy=nd.sobel(st,0)/8; nn=nor*2-1; nn[...,0]-=hx*.36*w[...,0]; nn[...,1]+=hy*.36*w[...,0]; nor=nrm(nn)*.5+.5; Image.fromarray((np.clip(st*.2+.5,0,1)*255).astype(np.uint8)).save(TMP+'/strand.png')
# 新零件没有纤维，补一层羊毛噪点
wl=np.asarray(Image.open('public/data/wool.webp').convert('L')).astype(np.float32)/255; ws=wl.shape[0]
def tri_wool(sc): return (wl[(np.abs(pf[...,1])*sc*ws).astype(int)%ws,(np.abs(pf[...,0]+.5*pf[...,2])*sc*ws).astype(int)%ws]-.5)
w1=tri_wool(2.6)*.65+tri_wool(5.3)*.35
for k,a in ((EAR,.30),(HOOF,.75),(FUSE,.35)): m=lf==k; col[m]*=(1+w1[m]*a)[:,None]
mat=np.zeros((RES,RES),np.float32)
for k,v in {EAR:.82,FUSE:.9,BELL_:.27}.items(): mat[lf==k]=v
for sel,v in ((bodyT,.52),(np.isin(lf,(LEGW,HOOF)),.56)): r_=np.clip(1-lb.sum(2),0,1); mat[sel]=((lb@np.array([1,.78,.9])+r_*v)/(lb.sum(2)+r_))[sel]
half=lambda im:im.reshape(1024,2,1024,2,-1).mean((1,3))
C8=np.concatenate([half(np.clip(col,0,1)),nd.gaussian_filter(half(mat)[...,0],.6)[...,None]],-1); Image.fromarray((np.clip(C8,0,1)*255+.5).astype(np.uint8),'RGBA').save(OUT+'/hero.webp',quality=80,method=6,exact=True,alpha_quality=60)
n2=nrm(half(nor*2-1)); g=np.concatenate([n2[...,0],n2[...,1]],1); g8=(np.clip(g*.5+.5,0,1)*255+.5).astype(np.uint8); Image.fromarray(np.repeat(g8[...,None],3,2)).save(OUT+'/hero.n.webp',quality=66,method=6)
# ---- 顶点：部位、权重 ----
d=np.load(TMP+'/asm.npz'); V,N,U,L,I,T,AO=(d[k] for k in ('V','N','U','L','I','T','AO')); low=np.load(TMP+'/low.npz'); src=V/S1+[0,GROUND,0]; x,y,z=src.T; W=np.zeros((len(V),4)); FUR={WOOL:1,KN:1,TA:1,LEGW:.9,RING:.55,BOW:.4,FACE:.22,EAR:.4,HL:.12,HR:.12,HOOF:.25,FUSE:.15,BELL_:0}
W[:,3]=[FUR[int(l)] for l in L]; W[:,0]=I; AO=np.where(L==FUSE,np.maximum(AO,.82),AO) # 棉线很细，不吃周围的闭塞，不然红色发黑
yr=lambda z:-.055-.16*np.clip(z,0,1); hw=smoothstep(-.16,.16,y-yr(z)); W[:,2]=hw; body=I==0
W[np.isin(L,(EAR,HL,HR,KN,BOW)),2]=1; W[L==BELL_,2]=.5; W[np.isin(L,(FUSE,LEGW,HOOF)),2]=0
hc=[np.array([s*.205,.27,.09]) for s in(-1,1)]
for h,s in ((HORNL,-1),(HORNR,1)):
    q=np.linalg.norm((src-np.array([s*.215,.31,.097]))/[.115,.115,.115],axis=1); w=smoothstep(1.35,.95,q)*body*(x*s>0); w=np.maximum(w,np.isin(L,(HL,HR))*(x*s>0)*smoothstep(1.5,1.1,q)); m=w>.02; W[m,0]=h; W[m,1]=w[m]
q=np.hypot(x,z-.165); w=smoothstep(.31,.43,y)*smoothstep(.185,.135,q)*body; w=np.maximum(w,(L==BOW)*smoothstep(.255,.42,y)); m=(w>.02)&~np.isin(W[:,0],(HORNL,HORNR)); W[m,0]=KNOT; W[m,1]=w[m]
q=np.linalg.norm(src-TAILC,axis=1); w=smoothstep(-.285,-.337,z)*smoothstep(.150,.110,q)*body; m=w>.02; W[m,0]=TAIL; W[m,1]=w[m]; W[body,2]=(hw*(1-w))[body]; m=L==FUSE; W[m,0]=TAIL; W[m,1]=1
m=I==BELL; W[m,1]=1
ea=np.array([earM@[1,0,0]*[s,1,1] for s in(-1,1)]); er=np.array([earR*[s,1,1] for s in(-1,1)])
for k in range(2): m=I==EARL+k; t=((src[m]-er[k])@ea[k])/.262; W[m,1]=.30+.70*smoothstep(.02,.85,t)
YH,YF=-.42,-.60 # 腿：胯（藏在身体里）→ 脚踝
for k in range(4): m=I==LEG0+k; W[m,1]=np.clip((YH-y[m])/(YH-YF),0,1)
# 同一个位置的几个顶点（贴图接缝、部位交界）必须用同样的权重，不然一动就裂
_,g=np.unique(np.round(V*16384).astype(np.int64)*64+(I[:,None]>0)*np.arange(1,4),axis=0,return_inverse=True); g=g.reshape(-1); o=np.lexsort((-W[:,1],g)); f=np.r_[True,g[o][1:]!=g[o][:-1]]; lead=o[f][g]; W[:,:3]=W[lead,:3]
# ---- 参数：支点、眼睛位置、脸的曲面、围巾挂点、碰撞椭球 ----
nz=lambda p:((np.asarray(p,float)-[0,GROUND,0])*S1).round(5).tolist(); ln=lambda v:(np.asarray(v,float)*S1).round(5).tolist()
Lsrc=low['P']; LT=low['T']; rg=np.unique(LT[low['lab']==RING]); R=Lsrc[rg]; bk=R[(np.abs(R[:,0])<.12)&(R[:,2]<-.2)]; print('RING back y',bk[:,1].min(),bk[:,1].max(),'z',bk[:,2].min(),bk[:,2].max())
wl_=np.unique(LT[np.isin(low['lab'],(WOOL,RING))]); q=Lsrc[wl_]; A=np.concatenate([q*q,q],1); k=np.linalg.lstsq(A,np.ones(len(q)),rcond=None)[0]; ce=-k[3:]/(2*k[:3]); r2=(1+(k[:3]*ce*ce).sum())/k[:3]; print('ELLIPSOID',ce,np.sqrt(r2))
meta=dict(v=1,nv=len(V),ni=T.size,S=S1,G=GROUND,part=dict(earL=EARL,earR=EARR,hornL=HORNL,hornR=HORNR,knot=KNOT,bell=BELL,tail=TAIL,leg=LEG0),
  piv=dict(earL=nz(er[0]),earR=nz(er[1]),hornL=nz(hc[0]),hornR=nz(hc[1]),knot=nz([0,.33,.15]),bell=nz(low['bellP']),tail=nz(TAILC+[0,-.055,.060])), # 支点在毛团下前方：一甩，毛团左右摆，线头跟着晃
  tip=dict(earL=nz(er[0]+ea[0]*.2),earR=nz(er[1]+ea[1]*.2),hornL=nz([-.215,.38,.097]),hornR=nz([.215,.38,.097]),knot=nz([0,.45,.17]),bell=nz(low['bellC']),tail=nz(low['fuseTip'])),
  legs=[dict(x=round(a*S1,5),z=round(b*S1,5)) for a,b in LEGS],hip=round((YH-GROUND)*S1,5),ankle=round((YF-GROUND)*S1,5),neck=nz([0,-.07,.02]),face=[float('%.6g'%v) for v in FC],fuse=nz(low['fuseTip']),thr=nrm(low['fuseTip']-low['fuseRoot']).round(5).tolist(),
  pom=nz(TAILC),ball=dict(c=nz(ce),r=ln(np.sqrt(r2))),ringBack=dict(y=[round((bk[:,1].min()-GROUND)*S1,5),round((bk[:,1].max()-GROUND)*S1,5)],z=round(float(bk[:,2].min())*S1,5)),box=[V.min(0).round(4).tolist(),V.max(0).round(4).tolist()])
json.dump(meta,open(OUT+'/hero.json','w'),separators=(',',':'))
# ---- 顶点缓存顺序 + 写包：头 16 字节，i16×3 位置（/16384），i8×4 法线+AO，u16×2 uv，u8×4 权重，u16 索引 ----
def reorder(T,nv,size=24):
    """Forsyth 顶点缓存优化的简版：贪心挑和缓存共享顶点最多的三角形"""
    adj=[[] for _ in range(nv)]
    for i,t in enumerate(T):
        for v in t: adj[v].append(i)
    left=np.array([len(a) for a in adj]); done=np.zeros(len(T),bool); cache=[]; out=[]; cur=0
    while len(out)<len(T):
        best=-1; bs=-1
        for ci,v in enumerate(cache):
            for i in adj[v]:
                if done[i]: continue
                s_=sum((1.5 if u in cache[-size:] else 0)+2/math.sqrt(max(left[u],1)) for u in T[i])+ci/size*.3
                if s_>bs: bs,best=s_,i
        if best<0:
            while done[cur]: cur+=1
            best=cur
        done[best]=True; out.append(best)
        for v in T[best]:
            left[v]-=1
            if v in cache: cache.remove(v)
            cache.append(v)
        cache=cache[-size:]
    return T[out]
T=reorder(T,len(V)); seen=np.full(len(V),-1); order=[]
for v in T.ravel():
    if seen[v]<0: seen[v]=len(order); order.append(v)
order=np.array(order); T=seen[T]; V,N,U,AO,W=V[order],N[order],U[order],AO[order],W[order]; n=len(V); assert n<65536
buf=[struct.pack('<4I',0x4f524548,n,T.size,0),np.clip(np.round(V*16384),-32767,32767).astype('<i2').tobytes()]; buf.append(b'\0'*(-sum(map(len,buf))%4))
buf+=[np.concatenate([np.round(N*127),np.clip(AO,0,1)[:,None]*127],1).astype(np.int8).tobytes(),np.round(np.stack([U[:,0],1-U[:,1]],1).clip(0,1)*65535).astype('<u2').tobytes(),np.concatenate([W[:,:1],np.round(W[:,1:]*255)],1).astype(np.uint8).tobytes(),T.astype('<u2').tobytes()]
import base64; meta['about']='小羊“小未”的身体网格和骨架尺寸。mesh 是整块顶点数据写成的 base64，读法见 src/render/hero.ts 的 bodyGeo'
meta['nv']=n; meta['mesh']=base64.b64encode(b''.join(buf)).decode(); json.dump(meta,open(OUT+'/hero.json','w',encoding='utf-8'),separators=(',',':'),ensure_ascii=False); tot=0
for f in ('hero.json','hero.webp','hero.n.webp'): k=os.path.getsize(f'{OUT}/{f}'); tot+=k; print(f,k)
print('顶点',n,'三角形',len(T),'合计 KB',tot/1024)
