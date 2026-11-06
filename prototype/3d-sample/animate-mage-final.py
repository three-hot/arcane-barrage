"""Author the mage's looping run and a readable wind-up / release / recovery cast.

Executed inside the existing Blender session via Blender MCP. The source .blend
is left intact; this writes a separate editable file and game asset.
"""
import bpy, math
from mathutils import Quaternion, Vector

rig = bpy.data.objects['Armature']
rig.animation_data_create()
for track in rig.animation_data.nla_tracks:
    track.mute = True

names = ['J_Bip_C_Hips','J_Bip_C_Spine','J_Bip_C_Chest','J_Bip_C_Head',
         'J_Bip_L_UpperArm','J_Bip_R_UpperArm','J_Bip_L_LowerArm','J_Bip_R_LowerArm',
         'J_Bip_L_UpperLeg','J_Bip_R_UpperLeg','J_Bip_L_LowerLeg','J_Bip_R_LowerLeg',
         'J_Bip_L_Foot','J_Bip_R_Foot']

def rot(name, axis, degrees):
    b = rig.pose.bones[name]
    rest = b.bone.matrix_local.to_quaternion()
    b.rotation_mode = 'QUATERNION'
    b.rotation_quaternion = rest.inverted() @ Quaternion(Vector(axis), math.radians(degrees)) @ rest

def reset():
    for b in rig.pose.bones:
        b.rotation_mode='QUATERNION'; b.rotation_quaternion=Quaternion((1,0,0,0)); b.location=(0,0,0); b.scale=(1,1,1)
    rig.pose.bones['J_Bip_C_Head'].scale=(1.6,1.6,1.6)
    rot('J_Bip_C_Head',(1,0,0),7)

def arm(side, down, swing, elbow):
    name='J_Bip_'+side+'_UpperArm'; b=rig.pose.bones[name]; rest=b.bone.matrix_local.to_quaternion()
    q=Quaternion(Vector((1,0,0)), math.radians(swing)) @ Quaternion(Vector((0,1,0)), math.radians(down))
    b.rotation_quaternion=rest.inverted() @ q @ rest
    # The source arms point sideways in their bind pose: Z bends the elbow;
    # rotating about X would merely twist the forearm.
    rot('J_Bip_'+side+'_LowerArm',(0,0,1),elbow if side=='L' else -elbow)

def key_all(frame):
    for name in names:
        b=rig.pose.bones[name]; b.keyframe_insert(data_path='rotation_quaternion',frame=frame,group=name)
        if name=='J_Bip_C_Head': b.keyframe_insert(data_path='scale',frame=frame,group=name)
        if name=='J_Bip_C_Hips': b.keyframe_insert(data_path='location',frame=frame,group=name)

def new_action(name):
    a=bpy.data.actions.get(name)
    if a:
        for fc in list(a.fcurves): a.fcurves.remove(fc)
    else:a=bpy.data.actions.new(name)
    rig.animation_data.action=a
    return a

new_action('walk')
for frame in range(1,20):
    reset(); phase=(frame-1)/18*2*math.pi; s=math.sin(phase)
    rot('J_Bip_C_Spine',(1,0,0),-15)
    rot('J_Bip_C_Chest',(0,0,1),3*s)
    for side,sgn in [('L',1),('R',-1)]:
        p=s*sgn
        rot('J_Bip_'+side+'_UpperLeg',(1,0,0),43*p)
        rot('J_Bip_'+side+'_LowerLeg',(1,0,0),-10-max(0,p)*60)
        rot('J_Bip_'+side+'_Foot',(1,0,0),max(0,p)*18)
    arm('L',-65,-42*s, -65); arm('R',65,42*s,-65)
    key_all(frame)

# Correct the hip height in each frame to keep the support foot near the floor.
# A very small lift during mid-stride preserves a running feel.
measure=[]
for frame in range(1,20):
    bpy.context.scene.frame_set(frame); dg=bpy.context.evaluated_depsgraph_get()
    ob=bpy.data.objects['Body'].evaluated_get(dg); mesh=ob.to_mesh()
    z=min((ob.matrix_world@v.co).z for v in mesh.vertices); ob.to_mesh_clear()
    measure.append((frame,z))
hip=rig.pose.bones['J_Bip_C_Hips']
for frame,z in measure:
    bpy.context.scene.frame_set(frame)
    lift=.025*abs(math.sin((frame-1)/18*2*math.pi))
    hip.location=hip.bone.matrix_local.to_3x3().inverted() @ Vector((0,0,-z+lift))
    hip.keyframe_insert(data_path='location',frame=frame,group=hip.name)

new_action('cast')
for frame in range(1,20):
    reset()
    # 1-5 anticipation, 6-11 thrust/release, 12-19 recovery.
    if frame <= 5: wind=(frame-1)/4; thrust=0
    elif frame <= 11: wind=1-(frame-5)/6; thrust=(frame-5)/6
    else: wind=0; thrust=max(0,1-(frame-11)/8)
    rot('J_Bip_C_Spine',(1,0,0),4*wind-7*thrust)
    rot('J_Bip_C_Chest',(0,0,1),-7*wind+8*thrust)
    arm('L',-65,12*wind-10*thrust,-25)
    b=rig.pose.bones['J_Bip_R_UpperArm']; rest=b.bone.matrix_local.to_quaternion()
    q=Quaternion(Vector((0,0,1)),math.radians(-25*wind+72*thrust)) @ Quaternion(Vector((0,1,0)),math.radians(65-32*thrust))
    b.rotation_quaternion=rest.inverted() @ q @ rest
    rot('J_Bip_R_LowerArm',(0,0,1),-35*wind+12*thrust)
    key_all(frame)

rig.animation_data.action=bpy.data.actions['idle']
for t in rig.animation_data.nla_tracks:t.mute=True
bpy.context.scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=r'E:\project\硅基拍档-output\项目\arcane-barrage-20261026\prototype\3d-sample\hero-assets\mage-final.blend')
rig.animation_data.action=None
for t in rig.animation_data.nla_tracks:t.mute=False
bpy.ops.object.select_all(action='DESELECT')
for ob in bpy.context.scene.objects:
    if ob==rig or ob.parent==rig or (ob.parent and ob.parent.parent==rig):ob.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=r'E:\project\硅基拍档-output\项目\arcane-barrage-20261026\prototype\3d-sample\hero-assets\mage-final.glb',export_format='GLB',use_selection=True,export_animations=True,export_animation_mode='ACTIONS')
print('Created mage-final blend and GLB')
