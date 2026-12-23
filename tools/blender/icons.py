# blender -b --factory-startup -P icons.py -- out.png id,id,...   全部物件的透明小图，12 列一张
import bpy, sys, os, math
import numpy as np
argv=sys.argv[sys.argv.index('--')+1:]; out=argv[0]; ids=argv[1].split(','); cols=12; rows=math.ceil(len(ids)/cols); C=144
bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene
eng=[e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]; s.render.engine='BLENDER_EEVEE' if 'BLENDER_EEVEE' in eng else 'BLENDER_EEVEE_NEXT'
w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.62,.58,.62,1); s.view_settings.view_transform='Standard'; s.render.film_transparent=True
YW={'table':0,'card':-22,'hongbao':-22,'fu':-18,'couplet':-25,'coin':-28}
for n,k in enumerate(ids):
    d=np.load(f'build/props/{k}.npz'); P=d['P']; h=d['half']; I=d['I'].reshape(-1,3); P=P-np.array([0,h[1],0])
    ya=math.radians(YW.get(k,-24)); ta=math.radians(38 if k in('table','coin') else 16); c,sn=math.cos(ya),math.sin(ya); X=P[:,0]*c+P[:,2]*sn; Z=-P[:,0]*sn+P[:,2]*c; Y=P[:,1]*math.cos(ta)-Z*math.sin(ta); Z2=P[:,1]*math.sin(ta)+Z*math.cos(ta)
    ex=max(X.max()-X.min(),Y.max()-Y.min()); X=(X-(X.max()+X.min())/2)/ex*1.84; Y=(Y-(Y.max()+Y.min())/2)/ex*1.84; Z2=Z2/ex*1.84
    V=np.stack([X,-Z2,Y],1); me=bpy.data.meshes.new(k); me.from_pydata(V.tolist(),[],I.tolist()); uv=me.uv_layers.new(name='u'); U=d['U'][I.reshape(-1)].copy(); U[:,1]=1-U[:,1]; uv.data.foreach_set('uv',U.astype(np.float32).ravel()); me.update()
    for p in me.polygons: p.use_smooth=True
    m=bpy.data.materials.new(k); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=1; tx=nt.nodes.new('ShaderNodeTexImage'); tx.image=bpy.data.images.load(os.path.abspath(f'build/tex/{k}.png')); nt.links.new(tx.outputs[0],b.inputs[0]); me.materials.append(m)
    ob=bpy.data.objects.new(k,me); s.collection.objects.link(ob); ob.location=((n%cols)*2,0,-(n//cols)*2)
for rot,en in (((math.radians(48),0,math.radians(32)),3.2),((math.radians(70),0,math.radians(-55)),1.0)):
    l=bpy.data.lights.new('l','SUN'); l.energy=en; l.use_shadow=False; o=bpy.data.objects.new('l',l); o.rotation_euler=rot; s.collection.objects.link(o)
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); s.collection.objects.link(co); s.camera=co; cam.type='ORTHO'
co.location=(cols-1,-20,-(rows-1)); co.rotation_euler=(math.pi/2,0,0); cam.ortho_scale=max(cols,rows)*2; s.render.resolution_x=cols*C; s.render.resolution_y=rows*C; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'; s.render.filepath=os.path.abspath(out); bpy.ops.render.render(write_still=True); print('SAVED',out,cols,rows)
