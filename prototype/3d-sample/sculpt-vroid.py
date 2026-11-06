import bpy, math
from mathutils import Quaternion, Vector

arm = bpy.data.objects['Armature']
def mat(name, color, metallic=0):
    m = bpy.data.materials.new(name); m.diffuse_color = (*color, 1); m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (*color, 1); bsdf.inputs['Roughness'].default_value = .83
    bsdf.inputs['Metallic'].default_value = metallic
    return m
navy = mat('Mage | midnight blue cloth', (.027,.043,.083))
red = mat('Mage | oxblood cloak', (.26,.035,.045))
redlight = mat('Mage | cloak inner', (.38,.075,.07))
gold = mat('Mage | antique gold', (.69,.43,.12), .3)
leather = mat('Mage | leather', (.115,.047,.028))
gem = mat('Mage | elemental crystal', (.04,.56,.72), .15)

def mesh(name, verts, faces, material, bone):
    data = bpy.data.meshes.new(name); data.from_pydata(verts, [], faces); data.update()
    ob = bpy.data.objects.new(name, data); bpy.context.collection.objects.link(ob)
    ob.data.materials.append(material); ob.parent = arm
    group = ob.vertex_groups.new(name=bone); group.add(list(range(len(verts))),1,'REPLACE')
    mod = ob.modifiers.new('Follow skeleton','ARMATURE'); mod.object=arm
    solid=ob.modifiers.new('Cloth thickness','SOLIDIFY'); solid.thickness=.009
    return ob

# Fitted crossed tunic panels, leather belt, and long split cloak follow the torso.
mesh('Tunic front', [(-.175,.12,1.34),(.175,.12,1.34),(.165,.14,1.02),(.20,.14,.80),(-.20,.14,.80),(-.165,.14,1.02)], [(0,1,2,3,4,5)], navy,'J_Bip_C_Spine')
mesh('Tunic overlap', [(-.16,.148,1.32),(.12,.149,1.31),(.035,.153,1.10),(-.16,.148,1.01)], [(0,1,2,3)], red,'J_Bip_C_Spine')
mesh('Diagonal gold trim', [(-.16,.156,1.31),(-.143,.157,1.31),(.048,.158,1.10),(.033,.158,1.09)], [(0,1,2,3)], gold,'J_Bip_C_Spine')
mesh('Waist belt', [(-.174,.159,1.065),(.174,.159,1.065),(.175,.159,.995),(-.175,.159,.995)], [(0,1,2,3)], leather,'J_Bip_C_Spine')
mesh('Belt buckle', [(-.035,.169,1.056),(.035,.169,1.056),(.035,.169,1.008),(-.035,.169,1.008)], [(0,1,2,3)], gold,'J_Bip_C_Spine')
mesh('Cloak', [(-.17,-.10,1.38),(0,-.115,1.40),(.17,-.10,1.38),(-.25,-.16,1.00),(0,-.18,1.01),(.25,-.16,1.00),(-.32,-.18,.70),(0,-.20,.68),(.32,-.18,.70)], [(0,1,4,3),(1,2,5,4),(3,4,7,6),(4,5,8,7)], red,'J_Bip_C_Spine')
mesh('Cloak left trim', [(-.17,-.115,1.38),(-.148,-.115,1.38),(-.23,-.175,1.00),(-.30,-.195,.70),(-.32,-.195,.70),(-.25,-.175,1.00)], [(0,1,2,3,4,5)], gold,'J_Bip_C_Spine')
mesh('Cloak right trim', [(.17,-.115,1.38),(.148,-.115,1.38),(.23,-.175,1.00),(.30,-.195,.70),(.32,-.195,.70),(.25,-.175,1.00)], [(0,1,2,3,4,5)], gold,'J_Bip_C_Spine')

# Use a clean game-ready rest pose and retain the full humanoid armature.
from mathutils import Quaternion
def world_rot(name, axis, degrees):
    p=arm.pose.bones[name]; q=p.bone.matrix_local.to_quaternion(); p.rotation_mode='QUATERNION'
    p.rotation_quaternion=q.inverted() @ Quaternion(Vector(axis),math.radians(degrees)) @ q
def pose(t,kind):
    for p in arm.pose.bones:
        p.rotation_mode='QUATERNION'; p.rotation_quaternion=Quaternion((1,0,0,0)); p.location=(0,0,0); p.scale=(1,1,1)
    arm.pose.bones['J_Bip_C_Head'].scale=(1.40,1.40,1.40)
    motion=math.sin(t*2*math.pi)
    world_rot('J_Bip_L_UpperArm',(0,1,0),-65 + (10*motion if kind=='walk' else 0))
    world_rot('J_Bip_R_UpperArm',(0,1,0),65 + (-10*motion if kind=='walk' else 0))
    if kind=='walk':
        world_rot('J_Bip_L_UpperLeg',(1,0,0),23*motion)
        world_rot('J_Bip_R_UpperLeg',(1,0,0),-23*motion)
        world_rot('J_Bip_L_LowerLeg',(1,0,0),max(0,-motion)*28)
        world_rot('J_Bip_R_LowerLeg',(1,0,0),max(0,motion)*28)
    elif kind=='cast':
        world_rot('J_Bip_R_UpperArm',(0,1,0),65-40*math.sin(t*math.pi))
        world_rot('J_Bip_R_LowerArm',(1,0,0),-40*math.sin(t*math.pi))
    else:
        world_rot('J_Bip_C_Chest',(1,0,0),1.5*motion)

animated=['J_Bip_C_Head','J_Bip_C_Chest','J_Bip_L_UpperArm','J_Bip_R_UpperArm','J_Bip_R_LowerArm','J_Bip_L_UpperLeg','J_Bip_R_UpperLeg','J_Bip_L_LowerLeg','J_Bip_R_LowerLeg']
arm.animation_data_create()
for name, frames in [('idle',49),('walk',25),('cast',19)]:
    action=bpy.data.actions.new(name); arm.animation_data.action=action
    for frame in range(1,frames+1,2):
        pose((frame-1)/(frames-1),name)
        for bone in animated:
            p=arm.pose.bones[bone]; p.keyframe_insert(data_path='rotation_quaternion',frame=frame,group=bone)
            if bone=='J_Bip_C_Head': p.keyframe_insert(data_path='scale',frame=frame,group=bone)
    arm.animation_data.action=None
    track=arm.animation_data.nla_tracks.new(); track.name=name
    track.strips.new(name,1,action)
    track.mute=True
pose(0,'idle')
bpy.context.scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=r'E:\project\硅基拍档-output\项目\arcane-barrage-20261026\prototype\3d-sample\hero-assets\mage-vroid-wip.blend')
print('model built')
