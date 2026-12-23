# blender -b --factory-startup -P build_props.py -- <outdir> <shard> <shards> [id,id...]
# 把 AI 模型统一朝向/尺寸/落地，减面做 LOD，重新展开贴图坐标，烘焙顶点 AO，表面采样点云（烟花要用），写成 npz
# 原模型的三角形和“从外面看不看得见”另存一份到 <outdir>_src，给 tools/bake_tex.py 重新烘贴图用
import bpy, sys, os, math, json, struct
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=os.getcwd(); sys.path.insert(0,os.path.join(ROOT,'assets-src','ai')); sys.path.insert(0,os.path.join(ROOT,'tools','blender'))
import importlib.util
sp=importlib.util.spec_from_file_location('plist',os.path.join(ROOT,'assets-src','ai','list.py')); L=importlib.util.module_from_spec(sp); sp.loader.exec_module(L)
from prop_fix import YAW, TILT, FLAT
argv=sys.argv[sys.argv.index('--')+1:]; OUT=argv[0]; shard,shards=int(argv[1]),int(argv[2]); only=argv[3].split(',') if len(argv)>3 else None
os.makedirs(OUT,exist_ok=True)
def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
CREASE=58
def smooth_normals(P,deg):
    """P 是展开的三角形角点；把同一位置上夹角小于 deg 的面法线按面积加权平均"""
    T=P.reshape(-1,3,3); fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); ar=np.linalg.norm(fn,axis=1,keepdims=True); u=fn/np.maximum(ar,1e-20)
    ext=float((P.max(0)-P.min(0)).max()); key=np.round(P/ext*8000).astype(np.int64); _,g=np.unique(key,axis=0,return_inverse=True); g=g.reshape(-1); order=np.argsort(g,kind='stable'); gs=g[order]; cuts=np.flatnonzero(np.diff(gs))+1; out=np.empty_like(P); c=math.cos(math.radians(deg)); f=np.arange(len(P))//3
    for idx in np.split(order,cuts):
        fi=f[idx]; un=u[fi]; W=(un@un.T>c).astype(np.float32); out[idx]=W@fn[fi]
    return out/np.maximum(np.linalg.norm(out,axis=1,keepdims=True),1e-20)
def grab(o):
    """返回按 (顶点,法线,uv) 去重后的网格，坐标换到游戏系：x右 y上 z朝向玩家"""
    me=o.data; me.calc_loop_triangles(); n=len(me.loop_triangles)*3
    li=np.empty(n,np.int32); me.loop_triangles.foreach_get('loops',li)
    vi=np.empty(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',vi)
    co=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)
    nr=np.empty(len(me.loops)*3,np.float32); me.corner_normals.foreach_get('vector',nr); nr=nr.reshape(-1,3)
    uv=np.zeros((len(me.loops),2),np.float32)
    if me.uv_layers.active: a=np.empty(len(me.loops)*2,np.float32); me.uv_layers.active.data.foreach_get('uv',a); uv=a.reshape(-1,2)
    P=co[vi[li]]; N=smooth_normals(P,CREASE); U=uv[li].copy(); U[:,1]=1-U[:,1]
    key=np.concatenate([np.round(P*20000),np.round(N*24),np.round(U*4096)],1).astype(np.int64)
    _,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True)
    return P[first],N[first],U[first],inv.reshape(-1).astype(np.int32)
def togame(a): return a[:,[1,2,0]]
def roty(a,ang):
    c,s=math.cos(ang),math.sin(ang); r=a.copy(); r[:,0]=a[:,0]*c+a[:,2]*s; r[:,2]=-a[:,0]*s+a[:,2]*c; return r
def fib(n):
    i=np.arange(n)+.5; ph=np.arccos(1-2*i/n); th=math.pi*(1+5**.5)*i; return np.stack([np.cos(th)*np.sin(ph),np.sin(th)*np.sin(ph),np.cos(ph)],1)
DIRS=[Vector(d) for d in fib(72)]
def ao(P,N,I,Pfull=None,Ifull=None):
    pf=P if Pfull is None else Pfull; jf=I if Ifull is None else Ifull
    bvh=BVHTree.FromPolygons([Vector(p) for p in pf.tolist()],jf.reshape(-1,3).tolist()); ext=float((pf.max(0)-pf.min(0)).max()); y0=float(pf[:,1].min()); out=np.empty(len(P),np.float32); cache={}
    for i,(p,n) in enumerate(zip(P.tolist(),N.tolist())):
        k=(round(p[0]/ext,3),round(p[1]/ext,3),round(p[2]/ext,3),round(n[0],1),round(n[1],1),round(n[2],1)); c=cache.get(k)
        if c is None:
            nv=Vector(n); o=Vector(p)+nv*ext*0.006; w=t=0.0
            for d in DIRS:
                q=d.dot(nv)
                if q<=0.05: continue
                w+=q; h=bvh.ray_cast(o,d,ext*0.55)
                if h[0] is not None: t+=q*(1-0.75*(h[3]/(ext*0.55)))
                elif d.y<0 and (o.y-y0)/-d.y<ext*0.35: t+=q*0.55
            c=1-t/w if w>0 else 1; cache[k]=c
        out[i]=c
    return out
def sample(P,U,I,n,rng):
    T=I.reshape(-1,3); a,b,c=P[T[:,0]],P[T[:,1]],P[T[:,2]]; ar=np.linalg.norm(np.cross(b-a,c-a),axis=1); ar=np.maximum(ar,1e-12); cdf=np.cumsum(ar)/ar.sum()
    f=np.searchsorted(cdf,(np.arange(n)+rng.random(n))/n).clip(0,len(T)-1); r1=np.sqrt(rng.random(n))[:,None]; r2=rng.random(n)[:,None]
    m=lambda X:(1-r1)*X[T[f,0]]+r1*(1-r2)*X[T[f,1]]+r1*r2*X[T[f,2]]
    return m(P),m(U)
def decim(o,target):
    me=o.data; me.calc_loop_triangles(); t=len(me.loop_triangles)
    if t<=target*1.05: return
    md=o.modifiers.new('d','DECIMATE'); md.ratio=target/t; md.use_collapse_triangulate=True; bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='d')
ROUND=dict(pine=2000,candle=1300,grandma=6400,grandpa=6000,auntie=6000,uncle=5600,kid=5200,coder=5600,vendor=4200,sheep_hill=5200,tangyuan=900,jujube=700,walnut=900,orange=900,apple=1000,peanut=700,pistachio=800,seed=360,bowl=1200,babaofan=1000,dumpling=1000,sheep_tangyuan=1800,sheep_dumpling=1700,sheep_orange=1700,candy_red=800,candy_blue=800,cabbage=900,jar=1100,snowman=1800,sheep_snow=1800,sheep_cotton=1900,sheep_cloud=2400,lantern=1000,basin=900,slipper=900,sheep_lantern=1900,sheep_lamp=2200,hill=1600,cat=1400,plumtree=9000,teapot=2600,hotpot=4500,chicken=2600,fish=3000,hen=2200,dog=2600,drum=2000,thermos=1500,fruitbasket=2800,kumquat=4000,lamp_rabbit=3600,lamp_fish=3600,lamp_horse=4000,crab=2400,baijiu=1200,soda=1100,winecup=700,teacup=1200,spoon=600,springroll=700,lambroll=1700,dumplings=5200,stonelion=3200,sheep_stone=2400,sheep_dance=3200,lion=5200)
def weld(o):
    """导入的网格在贴图接缝处是断开的，不焊上直接减面会碎成一片片"""
    import bmesh
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=(max(o.dimensions) or 1)*1e-4); bm.to_mesh(o.data); bm.free()
def rounder(o,target):
    import bmesh
    bm=bmesh.new(); bm.from_mesh(o.data); ext=max(o.dimensions) or 1; bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=ext*1e-4); bm.to_mesh(o.data); bm.free()
    try: o.data.free_custom_split_normals()
    except Exception: pass
    try: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception: pass
    md=o.modifiers.new('s','SUBSURF'); md.levels=1; md.render_levels=1; md.subdivision_type='CATMULL_CLARK'; md.uv_smooth='PRESERVE_BOUNDARIES'; md.boundary_smooth='PRESERVE_CORNERS'; bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='s'); decim(o,target)
def source(o):
    """原模型：每个三角形角点的位置和贴图坐标，外加一批表面点能不能从外面看见（0 全挡住，1 全敞开）"""
    me=o.data; me.calc_loop_triangles(); n=len(me.loop_triangles)*3
    li=np.empty(n,np.int32); me.loop_triangles.foreach_get('loops',li); pi=np.empty(n//3,np.int32); me.loop_triangles.foreach_get('polygon_index',pi)
    vi=np.empty(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',vi); co=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)
    a=np.empty(len(me.loops)*2,np.float32); me.uv_layers.active.data.foreach_get('uv',a); U=a.reshape(-1,2)[li].copy(); U[:,1]=1-U[:,1]
    P=co[vi[li]]; T=P.reshape(-1,3,3); fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); ar=np.linalg.norm(fn,axis=1); un=fn/np.maximum(ar,1e-20)[:,None]; ext=float((P.max(0)-P.min(0)).max())
    bvh=BVHTree.FromPolygons([Vector(p) for p in P.tolist()],np.arange(n).reshape(-1,3).tolist()); g=np.random.default_rng(5)
    m=np.maximum(2,np.ceil(ar/ar.sum()*16000)).astype(int); t=np.repeat(np.arange(len(T)),m); r1=np.sqrt(g.random(len(t)))[:,None]; r2=g.random(len(t))[:,None]
    VP=(1-r1)*T[t,0]+r1*(1-r2)*T[t,1]+r1*r2*T[t,2]; VV=np.empty(len(t),np.float32)
    for i,(p,nv) in enumerate(zip((VP+un[t]*ext*8e-4).tolist(),un[t].tolist())):
        q0=Vector(nv); q1=Vector(p); w=c=0.
        for d in DIRS:
            q=d.dot(q0)
            if q<=.06: continue
            w+=q
            if bvh.ray_cast(q1,d)[0] is None: c+=q
        VV[i]=c/w if w>0 else 0
    return P,U,VP.astype(np.float32),un[t].astype(np.float32),VV,t.astype(np.int32),pi
def cull(o,VV,t,pi):
    """删掉完全包在里面的面（只留紧挨着外表面的一圈，免得接缝漏光）"""
    import bmesh
    best=np.zeros(len(o.data.polygons),np.float32); np.maximum.at(best,pi[t],VV); hid=best<.012
    if not hid.any(): return 0
    bm=bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); seen={v.index for f in bm.faces if not hid[f.index] for v in f.verts}
    dead=[f for f in bm.faces if hid[f.index] and not any(v.index in seen for v in f.verts)]; k=len(dead); bmesh.ops.delete(bm,geom=dead,context='FACES'); bm.to_mesh(o.data); bm.free(); return k
def unwrap(o):
    """重新展开：岛与岛留边，缩小了也不串色"""
    for x in bpy.context.scene.objects: x.select_set(x==o)
    bpy.context.view_layer.objects.active=o; me=o.data
    while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name='UVMap'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(float(os.environ.get('UV_ANG','86'))),island_margin=.003,area_weight=.75,correct_aspect=False,scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin_method='FRACTION',margin=float(os.environ.get('UV_MAR','.002')),shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
# 有的模型只做了前半边，有的背面没窗没果子：沿切面镜像出后半边。值是 (从背面往前切掉几成，-1 是不切、只把前脸再贴一份到背后；后半边压扁到几成)
MIRROR=dict(wall=(0,.8),broom=(0,1),pistachio=(0,1),shop=(0,.5),kumquat=(-1,1),apartment=(.5,1),oldblock=(.5,1))
def halve(o,f):
    """f>0 切掉后面一截再扔掉切碎的小块；f=0 本来就是半边，把背后敞着的边拉到同一个平面上，两半才合得拢"""
    import bmesh
    bm=bmesh.new(); bm.from_mesh(o.data); x=[v.co.x for v in bm.verts]; a,b=min(x),max(x)
    if f>0:
        bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(a+(b-a)*f,0,0),plane_no=(1,0,0),clear_inner=True); left=set(bm.faces); tot=sum(q.calc_area() for q in bm.faces); dead=[]
        while left:
            st=[left.pop()]; isl=[]
            while st:
                q=st.pop(); isl.append(q)
                for e in q.edges:
                    for r in e.link_faces:
                        if r in left: left.discard(r); st.append(r)
            if sum(q.calc_area() for q in isl)<tot*.004: dead+=isl
        bmesh.ops.delete(bm,geom=dead,context='FACES')
    else:
        for v in bm.verts:
            if v.is_boundary and v.co.x<a+(b-a)*.45: v.co.x=a
    bm.to_mesh(o.data); bm.free()
def twice(P,N,U,I):
    z=(P[:,2].min()+P[:,2].max())/2; T=I.reshape(-1,3); T=T[(P[T][:,:,2]>z).all(1)]; Q=P.copy(); Q[:,2]=2*z-P[:,2]; M=N.copy(); M[:,2]*=-1; return np.concatenate([P,Q]),np.concatenate([N,M]),np.concatenate([U,U]),np.concatenate([I,(T[:,[0,2,1]]+len(P)).reshape(-1)]).astype(np.int32)
def mirror(P,N,U,I,zc,sq):
    ext=float((P.max(0)-P.min(0)).max()); P,N=P.copy(),N.copy(); s=np.abs(P[:,2]-zc)<ext*.014; P[s,2]=zc; t=s&(np.abs(N[:,2])<.85); N[t,2]=0; N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
    T=I.reshape(-1,3); T=T[~s[T].all(1)]; Q=P.copy(); Q[:,2]=zc-(P[:,2]-zc)*sq; M=N.copy(); M[:,2]=-N[:,2]/sq; M/=np.maximum(np.linalg.norm(M,axis=1,keepdims=True),1e-9)
    return np.concatenate([P,Q]),np.concatenate([N,M]),np.concatenate([U,U]),np.concatenate([T.reshape(-1),(T[:,[0,2,1]]+len(P)).reshape(-1)]).astype(np.int32)
def flat_mesh(id):
    """红包、福字、麻将之类：圆角薄盒，正面贴图。返回 (P,N,U,I)，U 前半图集给正面，后半给背面"""
    spec=FLAT[id]; w,h,d,r,kind=spec; import bmesh
    bm=bmesh.new()
    if kind=='coin':
        seg=20; ring=[]; hole=.17
        me=bpy.data.meshes.new('m')
        def quad(vs): bm.faces.new([bm.verts.new(v) for v in vs])
        for s in range(seg):
            a0,a1=2*math.pi*s/seg,2*math.pi*(s+1)/seg
            def inner(a):
                c,sn=math.cos(a),math.sin(a); k=hole/max(abs(c),abs(sn)); return c*k,sn*k
            o0,o1=(math.cos(a0)*.5,math.sin(a0)*.5),(math.cos(a1)*.5,math.sin(a1)*.5); i0,i1=inner(a0),inner(a1); z=d/2/w
            quad([(z,i0[0],i0[1]),(z,o0[0],o0[1]),(z,o1[0],o1[1]),(z,i1[0],i1[1])]); quad([(-z,i1[0],i1[1]),(-z,o1[0],o1[1]),(-z,o0[0],o0[1]),(-z,i0[0],i0[1])]); quad([(-z,o0[0],o0[1]),(-z,o1[0],o1[1]),(z,o1[0],o1[1]),(z,o0[0],o0[1])]); quad([(z,i0[0],i0[1]),(z,i1[0],i1[1]),(-z,i1[0],i1[1]),(-z,i0[0],i0[1])])
        bmesh.ops.scale(bm,vec=(w,w,h),verts=bm.verts)
    else:
        bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=(d,w,h),verts=bm.verts)
        if kind=='dia': bmesh.ops.rotate(bm,cent=(0,0,0),matrix=__import__('mathutils').Matrix.Rotation(math.pi/4,3,'X'),verts=bm.verts)
        if r>0: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=r,segments=2 if kind=='tile' else 1,profile=.5,affect='EDGES')
        if kind=='stick':
            for v in bm.verts:
                if v.co.z<0: v.co.x*=.55; v.co.y*=.55
        if kind=='tile': bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(d*(.42-.5),0,0),plane_no=(1,0,0)) # 白绿两色在这里分开
    bmesh.ops.triangulate(bm,faces=bm.faces); me=bpy.data.meshes.new('m'); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new('o',me); bpy.context.scene.collection.objects.link(o)
    for p in me.polygons: p.use_smooth=True
    bpy.context.view_layer.objects.active=o; o.select_set(True)
    try: bpy.ops.object.shade_auto_smooth(angle=math.radians(38))
    except Exception: pass
    dg=bpy.context.evaluated_depsgraph_get(); o2=bpy.data.objects.new('o2',bpy.data.meshes.new_from_object(o.evaluated_get(dg)))
    P,N,U,I=grab(o2); P=togame(P); N=togame(N); mn,mx=P.min(0),P.max(0); e=(mx-mn)
    f=(P-mn)/np.maximum(e,1e-9); back=N[:,2]<-.35; side=np.abs(N[:,2])<=.35
    U=np.stack([f[:,0]*.5,1-f[:,1]],1); U[back,0]=1-f[back,0]*.5
    if kind=='stick': U=np.stack([np.full(len(f),.25),1-f[:,1]],1)
    elif kind in('tile','dice'): # 一个面一个面地定贴图：倒角和侧面取纯色，不然会把正面的字扫成一道道条纹
        T=I.reshape(-1,3); g=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); g=np.repeat(g/np.maximum(np.linalg.norm(g,axis=1,keepdims=True),1e-12),3,0); c=np.repeat(f[T].mean(1),3,0); P,N,f=P[T].reshape(-1,3),N[T].reshape(-1,3),f[T].reshape(-1,3); U=np.stack([f[:,0]*.5,1-f[:,1]],1)
        if kind=='tile': q=g[:,2]<.9; U[q]=[.02,.5]; U[q&(c[:,2]<.42)]=[.75,.5]
        else: ax=np.abs(g).argmax(1); X=ax==0; Y=ax==1; U[X]=np.stack([.5+f[X,2]*.5,1-f[X,1]],1); U[Y]=np.stack([.5+f[Y,0]*.5,f[Y,2]],1); U[np.abs(g).max(1)<.95]=[.02,.02]
        r=np.concatenate([np.round(P,6),np.round(N,3),np.round(U,4)],1); _,fi,inv=np.unique(r,axis=0,return_index=True,return_inverse=True); P,N,U,I=P[fi],N[fi],U[fi],inv.reshape(-1).astype(np.int32)
    return P,N,U.astype(np.float32),I
def table_mesh():
    seg=96; prof=[(0,.75,1),(.3,.75,1),(.62,.75,1),(.9,.75,1),(1.08,.75,1),(1.094,.7555,1),(1.108,.7605,1),(1.123,.7612,1),(1.137,.7565,1),(1.149,.744,1),(1.162,.71,1),(1.158,.66,1),(1.15,.60,1),(1.146,.545,1),(1.10,.555,2),(.30,.60,2),(.2,.55,2),(.16,.3,2),(.24,.09,2),(.44,.03,2),(.46,0,2)]
    P=[];U=[];I=[]; s=0; arc=[0]
    for a,b in zip(prof,prof[1:]): s+=math.hypot(b[0]-a[0],b[1]-a[1]); arc.append(s)
    for j,(r,y,k) in enumerate(prof):
        for i in range(seg+1):
            a=2*math.pi*i/seg; w=1+.022*math.sin(a*24)*(max(0,.735-y)/.19 if k==1 else 0); P.append((math.cos(a)*r*w,y,math.sin(a)*r*w)); q=min(arc[j],1.335)/1.36*.485; U.append((.5+math.cos(a)*q,.5+math.sin(a)*q) if k==1 else (.5+math.cos(a)*.05,.93))
    for j in range(len(prof)-1):
        for i in range(seg):
            a=j*(seg+1)+i; b=a+1; c=a+seg+1; d=c+1; I+=[a,b,c,b,d,c]
    P=np.array(P,np.float32); U=np.array(U,np.float32); I=np.array(I,np.int32); T=I.reshape(-1,3); fn=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); N=np.zeros_like(P)
    for k in range(3): np.add.at(N,T[:,k],fn)
    N[:seg+1]=(0,1,0); n1=seg+1
    for j in range(len(prof)): m=(N[j*n1]+N[j*n1+seg]); N[j*n1]=m; N[j*n1+seg]=m
    N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
    if N[2*n1,1]<0: N=-N; I=I.reshape(-1,3)[:,[0,2,1]].reshape(-1)
    return P,N,U,I
FAR=dict(grove=240,citywall=170,stall_food=360,stall_goods=360,shop=360,trike=230,oldblock=280,parkbench=125,bench=100,woodpile=160,house=230,dog=230) # 远模减多了会缺块、变形的，单独多留点面
def lod2(k,P,U,A,I):
    """远景用的第三级：屏幕上不到两指宽的东西，一两百个面就够。从第二级接着减"""
    from mathutils.kdtree import KDTree
    n=len(I)//3; want=FAR.get(k) or max(min(n,90),min(int(n*.24),170)); R=P[:,[2,0,1]]; me=bpy.data.meshes.new('f'); me.from_pydata(R.tolist(),[],I.reshape(-1,3).tolist()); lay=me.uv_layers.new(name='UVMap'); li=np.empty(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',li); u=U[li].copy(); u[:,1]=1-u[:,1]; lay.data.foreach_set('uv',u.astype(np.float32).reshape(-1)); me.update()
    o=bpy.data.objects.new('f',me); bpy.context.scene.collection.objects.link(o); weld(o); decim(o,want); p,m,uv,i=grab(o); p,m=togame(p),togame(m); t=KDTree(len(P))
    for k,v in enumerate(P.tolist()): t.insert(v,k)
    t.balance(); a=np.array([A[t.find(v)[1]] for v in p.tolist()],np.float32); m/=np.maximum(np.linalg.norm(m,axis=1,keepdims=True),1e-9); return dict(P2=p.astype(np.float32),N2=m.astype(np.float32),U2=uv.astype(np.float32),A2=a,I2=i)
if os.environ.get('LOD2'): # 只给已有的模型补第三级
    import glob
    for n,f in enumerate(sorted(glob.glob(OUT+'/*.npz'))):
        k=os.path.basename(f)[:-4]
        if n%shards!=shard or k in FLAT or k=='table' or (only and k not in only): continue
        clear(); d=dict(np.load(f)); d.update(lod2(k,d['P1'],d['U1'],d['A1'],d['I1'])); np.savez(f,**d); print('LOD2',k,len(d['I'])//3,len(d['I1'])//3,len(d['I2'])//3,flush=True)
    sys.exit(0)
ids=[k for k in list(L.ITEMS)+[f for f in FLAT if f not in L.ITEMS]+['table']]
if only: ids=[k for k in ids if k in only]
rng=np.random.default_rng(2027)
for n,k in enumerate(ids):
    if n%shards!=shard: continue
    clear()
    if k=='table': P,N,U,I=table_mesh(); dim=2.324; P1=N1=U1=I1=None
    elif k in FLAT: P,N,U,I=flat_mesh(k); dim=max(FLAT[k][0],FLAT[k][1]); P1=N1=U1=I1=None
    else:
        f=f'assets-src/ai/glb/{k}_1.glb'
        if not os.path.exists(f): print('MISSING',k); continue
        dim,tris=L.ITEMS[k][0],L.ITEMS[k][1]
        bpy.ops.import_scene.gltf(filepath=os.path.abspath(f)); ms=[o for o in bpy.context.scene.objects if o.type=='MESH']
        for o in ms: o.select_set(True)
        bpy.context.view_layer.objects.active=ms[0]
        if len(ms)>1: bpy.ops.object.join()
        o=bpy.context.view_layer.objects.active; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
        weld(o); SRC=source(o); gone=cull(o,SRC[4],SRC[5],SRC[6]); (halve(o,MIRROR[k][0]) if MIRROR.get(k,(-1,))[0]>=0 else None); (rounder(o,ROUND[k]) if k in ROUND else decim(o,int(tris*1.12))); unwrap(o); P,N,U,I=grab(o)
        t0=len(I)//3; lo=o.copy(); lo.data=o.data.copy(); bpy.context.scene.collection.objects.link(lo); bpy.context.view_layer.objects.active=lo
        weld(lo); decim(lo,max(64,min(int(t0*.3),1000))); P1,N1,U1,I1=grab(lo); P,N,P1,N1=togame(P),togame(N),togame(P1),togame(N1); Q=[togame(SRC[0]),togame(SRC[2]),togame(SRC[3])]
    yw=math.radians(YAW.get(k,0))
    if yw: P,N=roty(P,yw),roty(N,yw)
    if P1 is not None and yw: P1,N1=roty(P1,yw),roty(N1,yw); Q=[roty(x,yw) for x in Q]
    if k in TILT: # 躺平
        ax,ang=TILT[k]; c,s=math.cos(math.radians(ang)),math.sin(math.radians(ang)); M=np.array([[1,0,0],[0,c,-s],[0,s,c]] if ax=='x' else [[c,-s,0],[s,c,0],[0,0,1]],np.float32)
        P,N=P@M.T,N@M.T
        if P1 is not None: P1,N1=P1@M.T,N1@M.T; Q=[x@M.T for x in Q]
    nf=len(I)//3
    if k in MIRROR:
        if MIRROR[k][0]<0: P,N,U,I=twice(P,N,U,I); P1,N1,U1,I1=twice(P1,N1,U1,I1)
        else: zc,sq=float(P[:,2].min()),MIRROR[k][1]; P,N,U,I=mirror(P,N,U,I,zc,sq); P1,N1,U1,I1=mirror(P1,N1,U1,I1,zc,sq); nf=len(I)//6
    mn,mx=P.min(0),P.max(0); sc=dim/float((mx-mn).max()); ce=np.array([(mn[0]+mx[0])/2,mn[1],(mn[2]+mx[2])/2],np.float32)
    P=(P-ce)*sc; A=ao(P,N,I)
    if P1 is None: P1,N1,U1,I1,A1=P,N,U,I,A
    else:
        P1=(P1-ce)*sc; A1=ao(P1,N1,I1,P,I); os.makedirs(OUT+'_src',exist_ok=True)
        np.savez(os.path.join(OUT+'_src',k+'.npz'),P=((Q[0]-ce)*sc).astype(np.float32),U=SRC[1],VP=((Q[1]-ce)*sc).astype(np.float32),VN=Q[2].astype(np.float32),VV=SRC[4]); print('SRC',k,'看不见的点',round(float((SRC[4]<.012).mean()),3),'删面',gone,flush=True)
    nl=lambda N:N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
    SP,SU=sample(P,U,I,1024,rng); mn,mx=P.min(0),P.max(0)
    far=lod2(k,P1,U1,A1,I1) if k not in FLAT and k!='table' else {}
    np.savez(os.path.join(OUT,k+'.npz'),**far,P=P.astype(np.float32),N=nl(N).astype(np.float32),U=U.astype(np.float32),A=A,I=I,P1=P1.astype(np.float32),N1=nl(N1).astype(np.float32),U1=U1.astype(np.float32),A1=A1,I1=I1,nf=nf,SP=SP.astype(np.float32),SU=SU.astype(np.float32),half=np.array([(mx[0]-mn[0])/2,(mx[1]-mn[1])/2,(mx[2]-mn[2])/2],np.float32))
    print('PROP',k,'v',len(P),'t',len(I)//3,'lod1',len(I1)//3,'half',[round(float(x),4) for x in (mx-mn)/2],flush=True)
