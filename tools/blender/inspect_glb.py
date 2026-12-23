# blender -b --factory-startup -P inspect_glb.py -- out.png file.glb...   每个模型 4 个角度排一行
import bpy, sys, math, os
from mathutils import Vector
argv=sys.argv[sys.argv.index('--')+1:]; out=argv[0]; files=argv[1:]
C=240; rows=len(files)
import numpy as np
sheet=np.zeros((rows*C,4*C,4),dtype=np.float32)
def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene
    s.render.engine='BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
    s.render.resolution_x=C; s.render.resolution_y=C; s.render.film_transparent=False
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.25,.27,.36,1); w.node_tree.nodes['Background'].inputs[1].default_value=1.0
    s.view_settings.view_transform='Standard'
    for e,rot,en in ((0,(math.radians(50),0,math.radians(35)),3.0),(1,(math.radians(60),0,math.radians(-120)),1.0)):
        l=bpy.data.lights.new('l%d'%e,'SUN'); l.energy=en; o=bpy.data.objects.new('l%d'%e,l); o.rotation_euler=rot; s.collection.objects.link(o)
    cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); s.collection.objects.link(co); s.camera=co; cam.type='ORTHO'
    return s,co,cam
for r,f in enumerate(files):
    s,co,cam=setup()
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(f))
    ms=[o for o in s.objects if o.type=='MESH']; tris=0; mn=Vector((1e9,)*3); mx=-mn; vs=0
    for o in ms:
        me=o.data; me.calc_loop_triangles(); tris+=len(me.loop_triangles); vs+=len(me.vertices)
        for v in me.vertices:
            p=o.matrix_world@v.co; mn=Vector(map(min,mn,p)); mx=Vector(map(max,mx,p))
    imgs=[(i.name,tuple(i.size)) for i in bpy.data.images if i.size[0]>0]
    print('INFO',os.path.basename(f),'parts',len(ms),'verts',vs,'tris',tris,'size',tuple(round(x,3) for x in (mx-mn)),'img',imgs)
    ce=(mn+mx)/2; R=(mx-mn).length/2; cam.ortho_scale=R*1.9
    for k,az in enumerate((0,90,180,35)):
        a=math.radians(az-90); el=math.radians(18 if k<3 else 38)
        d=Vector((math.cos(a)*math.cos(el),math.sin(a)*math.cos(el),math.sin(el)))
        co.location=ce+d*R*4; co.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler(); cam.clip_end=R*20
        p=os.path.join(os.environ['TEMP'],f'insp_{os.getpid()}.png'); s.render.filepath=p; bpy.ops.render.render(write_still=True)
        im=bpy.data.images.load(p); a_=np.array(im.pixels[:],dtype=np.float32).reshape(C,C,4); bpy.data.images.remove(im)
        y0=(rows-1-r)*C; sheet[y0:y0+C,k*C:(k+1)*C]=a_
im=bpy.data.images.new('sheet',4*C,rows*C); im.pixels=sheet.ravel().tolist(); im.filepath_raw=os.path.abspath(out); im.file_format='PNG'; im.save()
print('SAVED',out)
