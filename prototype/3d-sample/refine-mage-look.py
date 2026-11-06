"""Non-destructive visual refinement of the existing animated mage."""
import bpy, math
from mathutils import Vector

rig=bpy.data.objects['Armature']
for track in rig.animation_data.nla_tracks:track.mute=True
rig.animation_data.action=bpy.data.actions['idle'];bpy.context.scene.frame_set(1)
hair=bpy.data.objects['Hair001']
# Lift only the lowest forward fringe, retaining its original strands and silhouette.
for vertex in hair.data.vertices:
    x,y,z=vertex.co
    front=max(0,min(1,(y-.068)/.04))
    lower=max(0,min(1,(1.660-z)/.05))
    vertex.co.z += .018*front*lower
hair.data.update()

gold=bpy.data.materials['Mage | antique gold']
red=bpy.data.materials['Mage | oxblood cloak']
navy=bpy.data.materials['Mage | midnight blue cloth']
gem=bpy.data.materials['Mage | elemental crystal']
navy.diffuse_color=(.04,.069,.12,1)
next(n for n in navy.node_tree.nodes if n.type=='BSDF_PRINCIPLED').inputs['Base Color'].default_value=(.04,.069,.12,1)

for name in ['Cloak','Cloak left trim','Cloak right trim']:
    ob=bpy.data.objects[name]
    for vertex in ob.data.vertices:
        x,y,z=vertex.co;t=max(0,min(1,(1.38-z)/.68));vertex.co.x=x*(.93+.07*t)
        vertex.co.y+=.009*math.cos((x/.32)*math.pi*3)*t*(1-t)
        if t>.85:vertex.co.z+=.022*((t-.85)/.15)*max(0,1-abs(x)/.32)
    ob.data.update()

def surface(name, vertices, faces, material, bone, thickness=.003):
    data=bpy.data.meshes.new(name);data.from_pydata(vertices,[],faces);data.materials.append(material);data.update()
    obj=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(obj);obj.parent=rig
    obj.vertex_groups.new(name=bone).add(list(range(len(vertices))),1,'REPLACE')
    arm=obj.modifiers.new('Follow skeleton','ARMATURE');arm.object=rig
    if thickness: solid=obj.modifiers.new('Tailored thickness','SOLIDIFY');solid.thickness=thickness
    return obj

def loop_strip(name, rings, material, bone):
    count=32; verts=[]
    for z,rx,ry in rings:
        for i in range(count):
            a=i*math.tau/count;verts.append((rx*math.cos(a),ry*math.sin(a),z))
    faces=[(j*count+i,j*count+(i+1)%count,(j+1)*count+(i+1)%count,(j+1)*count+i) for j in range(len(rings)-1) for i in range(count)]
    ob=surface(name,verts,faces,material,bone)
    for poly in ob.data.polygons:poly.use_smooth=True
    return ob

# A narrow embroidered hem makes the short tunic read as fabric from afar.
loop_strip('Tunic hem piping',[(.824,.200,.152),(.800,.207,.158)],gold,'J_Bip_C_Spine')

# Soft pointed collar panels break up the plain high-neck silhouette.
surface('Collar left', [(-.15,.078,1.425),(-.06,.126,1.445),(-.015,.145,1.34),(-.103,.14,1.355)],[(0,1,2,3)],red,'J_Bip_C_UpperChest')
surface('Collar right',[(.15,.078,1.425),(.06,.126,1.445),(.015,.145,1.34),(.103,.14,1.355)],[(0,1,2,3)],red,'J_Bip_C_UpperChest')
surface('Collar left edging',[(-.15,.081,1.426),(-.14,.091,1.428),(-.095,.147,1.352),(-.104,.146,1.351)],[(0,1,2,3)],gold,'J_Bip_C_UpperChest')
surface('Collar right edging',[(.15,.081,1.426),(.14,.091,1.428),(.095,.147,1.352),(.104,.146,1.351)],[(0,1,2,3)],gold,'J_Bip_C_UpperChest')

# Cuff bands are skinned to each forearm and follow the existing run/cast clips.
for side,sign in [('L',-1),('R',1)]:
    count=24;verts=[]
    for x in [sign*.535,sign*.558]:
        for i in range(count):
            a=math.tau*i/count;verts.append((x,.007+.072*math.cos(a),1.397+.071*math.sin(a)))
    faces=[(i,(i+1)%count,(i+1)%count+count,i+count) for i in range(count)]
    cuff=surface('Cuff embroidery '+side,verts,faces,gold,'J_Bip_'+side+'_LowerArm',.002)
    for p in cuff.data.polygons:p.use_smooth=True

# A faceted elemental emblem is laid onto the draped cape. The runtime applies
# the same small deformation as the cape, so it remains attached while running.
def cape_point(x,z):
    t=max(0,min(1,(1.38-z)/.68));w=.17+.15*t;u=max(0,min(1,(x/w+1)/2))
    return (x,-.145-.105*t-.035*math.sin(math.pi*u)-.012*math.cos(u*math.pi*6)*t-.012,z)
def ribbon(name, points, width, material):
    verts=[]
    for i,(x,z) in enumerate(points):
        prev=points[max(0,i-1)];nxt=points[min(len(points)-1,i+1)]
        dx=nxt[0]-prev[0];dz=nxt[1]-prev[1];length=max(.0001,math.hypot(dx,dz));nx=-dz/length*width/2;nz=dx/length*width/2
        verts.extend([cape_point(x+nx,z+nz),cape_point(x-nx,z-nz)])
    faces=[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(points)-1)]
    return surface(name,verts,faces,material,'J_Bip_C_Spine',.001)
ribbon('Cloak sigil frame',[(0,1.20),(.075,1.10),(0,1.00),(-.075,1.10),(0,1.20)],.008,gold)
ribbon('Cloak sigil core',[(0,1.158),(.025,1.10),(0,1.045),(-.025,1.10),(0,1.158)],.011,gem)
ribbon('Cloak sigil upper',[(0,1.245),(0,1.215)],.007,gold)
ribbon('Cloak sigil lower',[(0,.984),(0,.95)],.007,gold)

rig.animation_data.action=bpy.data.actions['idle'];bpy.context.scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=r'E:\project\硅基拍档-output\项目\arcane-barrage-20261026\prototype\3d-sample\hero-assets\mage-refined.blend')
rig.animation_data.action=None
for track in rig.animation_data.nla_tracks:track.mute=False
bpy.ops.object.select_all(action='DESELECT')
for obj in bpy.context.scene.objects:
    if obj==rig or obj.parent==rig or (obj.parent and obj.parent.parent==rig):obj.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=r'E:\project\硅基拍档-output\项目\arcane-barrage-20261026\prototype\3d-sample\hero-assets\mage-refined.glb',export_format='GLB',use_selection=True,export_animations=True,export_animation_mode='ACTIONS',export_anim_slide_to_zero=True,export_anim_single_armature=False)
print('Refined model exported')
