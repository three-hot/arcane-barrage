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

def curve(u, data):
    u=u%1.0
    for (a,x),(b,y) in zip(data,data[1:]):
        if a<=u<=b:
            t=(u-a)/(b-a); t=t*t*(3-2*t)
            return x+(y-x)*t
    return data[-1][1]

thigh=[(0,30),(.12,5),(.32,-30),(.45,-18),(.62,8),(.82,35),(1,30)]
knee=[(0,-12),(.12,-28),(.32,-22),(.45,-85),(.62,-90),(.82,-38),(1,-12)]
new_action('walk')
for frame in range(1,18):
    reset(); u=(frame-1)/16; s=math.sin(u*2*math.pi)
    rot('J_Bip_C_Spine',(1,0,0),-10)
    rot('J_Bip_C_Hips',(0,0,1),5*s)
    rot('J_Bip_C_Chest',(0,0,1),-7*s)
    for side,offset in [('L',0),('R',.5)]:
        t=(u+offset)%1; upper=curve(t,thigh); lower=curve(t,knee)
        rot('J_Bip_'+side+'_UpperLeg',(1,0,0),upper)
        rot('J_Bip_'+side+'_LowerLeg',(1,0,0),lower)
        rot('J_Bip_'+side+'_Foot',(1,0,0),-(upper+lower)*.65)
    arm('L',-65,-32*s,-50+12*s); arm('R',65,32*s,-50-12*s)
    key_all(frame)

# Lower the hips enough to allow the planted foot to sweep back while the
# character travels. Solve thigh and shin angles numerically at the six
# support frames of each foot: this keeps the ankle fixed in world space at
# 3 units/sec instead of sliding in the direction of travel.
hip=rig.pose.bones['J_Bip_C_Hips']
for frame in range(1,18):
    bpy.context.scene.frame_set(frame); u=(frame-1)/16
    lift=.022*max(0,math.sin(4*math.pi*u))**2
    hip.location=hip.bone.matrix_local.to_3x3().inverted() @ Vector((0,0,-.12+lift))
    hip.keyframe_insert(data_path='location',frame=frame,group=hip.name)
    for side,offset in [('L',0),('R',.5)]:
        t=(u+offset)%1
        if t>.3126: continue
        upper=curve(t,thigh); lower=curve(t,knee)
        target=Vector((.31-2*t,.127))
        def foot(a,b):
            rot('J_Bip_'+side+'_UpperLeg',(1,0,0),a)
            rot('J_Bip_'+side+'_LowerLeg',(1,0,0),b)
            bpy.context.view_layer.update()
            p=rig.matrix_world@rig.pose.bones['J_Bip_'+side+'_Foot'].head
            return Vector((p.y,p.z))
        for _ in range(15):
            p=foot(upper,lower); err=target-p
            if err.length<.001:break
            da=(foot(upper+.5,lower)-p)/.5;db=(foot(upper,lower+.5)-p)/.5
            det=da.x*db.y-db.x*da.y
            if abs(det)<1e-6:break
            sa=max(-15,min(15,(err.x*db.y-db.x*err.y)/det))
            sb=max(-15,min(15,(da.x*err.y-err.x*da.y)/det))
            upper=max(-75,min(75,upper+sa));lower=max(-130,min(-2,lower+sb))
        foot(upper,lower)
        for name in ['J_Bip_'+side+'_UpperLeg','J_Bip_'+side+'_LowerLeg']:
            rig.pose.bones[name].keyframe_insert(data_path='rotation_quaternion',frame=frame,group=name)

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
bpy.ops.wm.save_as_mainfile(filepath=r'E:\project\硅基拍档-output\项目\arcane-barrage-20261026\prototype\3d-sample\hero-assets\mage-natural-run.blend')
rig.animation_data.action=None
for t in rig.animation_data.nla_tracks:t.mute=False
bpy.ops.object.select_all(action='DESELECT')
for ob in bpy.context.scene.objects:
    if ob==rig or ob.parent==rig or (ob.parent and ob.parent.parent==rig):ob.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=r'E:\project\硅基拍档-output\项目\arcane-barrage-20261026\prototype\3d-sample\hero-assets\mage-natural-run.glb',export_format='GLB',use_selection=True,export_animations=True,export_animation_mode='ACTIONS',export_anim_slide_to_zero=True)
print('Created mage-final blend and GLB')
