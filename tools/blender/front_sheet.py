# blender -b --factory-startup -P front_sheet.py -- out.png cols id,id,...   按游戏朝向（+z 朝镜头）排一张总览，检查朝向
import bpy, sys, os, math, re
import numpy as np
argv=sys.argv[sys.argv.index('--')+1:]; out=argv[0]; cols=int(argv[1]); ids=argv[2].split(',')
bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene
eng=[e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]; s.render.engine='BLENDER_EEVEE' if 'BLENDER_EEVEE' in eng else 'BLENDER_EEVEE_NEXT'
w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.25,.27,.36,1)
s.view_settings.view_transform='Standard'
rows=math.ceil(len(ids)/cols); C=170
for n,k in enumerate(ids):
    d=np.load(f'build/props/{k}.npz'); P=d['P']; h=d['half']; q=float(max(h)); I=d['I'].reshape(-1,3); P=(P-np.array([0,h[1],0]))/q
    a=math.radians(0); V=np.stack([P[:,0],-P[:,2],P[:,1]],1); me=bpy.data.meshes.new(k); me.from_pydata(V.tolist(),[],I.tolist()); uv=me.uv_layers.new(name='u'); U=d['U'][I.reshape(-1)].copy(); U[:,1]=1-U[:,1]; uv.data.foreach_set('uv',U.astype(np.float32).ravel()); me.update()
    for p in me.polygons: p.use_smooth=True
    m=bpy.data.materials.new(k); m.use_nodes=True; f=f'assets-src/ai/glb/{k}_1.glb'
    if os.path.exists(f):
        import struct,json
        b=open(f,'rb').read(); nn=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+nn]); off=28+nn; t=j['textures'][j['materials'][0]['pbrMetallicRoughness'].get('baseColorTexture',{'index':0})['index']]; src=t.get('source')
        if src is None: src=next(iter(t['extensions'].values()))['source']
        v=j['bufferViews'][j['images'][src]['bufferView']]; o=off+v.get('byteOffset',0); ext='.webp' if b[o:o+4]==b'RIFF' else '.jpg' if b[o:o+2]==b'\xff\xd8' else '.png'; tp=os.path.join(os.environ['TEMP'],f'fs_{os.getpid()}_{k}{ext}'); open(tp,'wb').write(b[o:o+v['byteLength']]); im=bpy.data.images.load(tp); im.scale(256,256)
        tx=m.node_tree.nodes.new('ShaderNodeTexImage'); tx.image=im; m.node_tree.links.new(tx.outputs[0],m.node_tree.nodes['Principled BSDF'].inputs[0])
    m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=1; me.materials.append(m)
    ob=bpy.data.objects.new(k,me); s.collection.objects.link(ob); cx=(n%cols)*2.5; cy=-(n//cols)*2.7; ob.location=(cx,0,cy); ob.rotation_euler=(math.radians(14),0,0)
    tc=bpy.data.curves.new(k+'t','FONT'); tc.body=k; tc.size=.27; to=bpy.data.objects.new(k+'t',tc); to.location=(cx-1.15,-2.2,cy-1.32); to.rotation_euler=(math.pi/2,0,0); s.collection.objects.link(to)
for rot,en in (((math.radians(50),0,math.radians(30)),3.0),((math.radians(70),0,math.radians(-50)),1.2)):
    l=bpy.data.lights.new('l','SUN'); l.energy=en; o=bpy.data.objects.new('l',l); o.rotation_euler=rot; s.collection.objects.link(o)
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); s.collection.objects.link(co); s.camera=co; cam.type='ORTHO'; W=cols*2.5; H=rows*2.7
co.location=((cols-1)*1.25,-20,-(rows-1)*1.35); co.rotation_euler=(math.pi/2,0,0); cam.ortho_scale=max(W,H); s.render.resolution_x=int(cols*C); s.render.resolution_y=int(rows*C*1.08); s.render.filepath=os.path.abspath(out); s.render.image_settings.file_format='PNG'; bpy.ops.render.render(write_still=True); print('SAVED',out)
