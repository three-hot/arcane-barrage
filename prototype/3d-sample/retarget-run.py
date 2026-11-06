import bpy, math
from mathutils import Quaternion, Vector
src=bpy.data.objects['Rig']; dst=bpy.data.objects['Armature']
for obj in [src,dst]:
    for track in obj.animation_data.nla_tracks:track.mute=True
src.animation_data.action=bpy.data.actions['Jog_Fwd_Loop']
mapping=[('DEF-hips','J_Bip_C_Hips'),('DEF-spine.001','J_Bip_C_Spine'),('DEF-spine.002','J_Bip_C_Chest'),('DEF-spine.003','J_Bip_C_UpperChest'),('DEF-neck','J_Bip_C_Neck'),('DEF-head','J_Bip_C_Head')]
for side in ['L','R']:
    mapping += [('DEF-shoulder.'+side,'J_Bip_'+side+'_Shoulder'),('DEF-upper_arm.'+side,'J_Bip_'+side+'_UpperArm'),('DEF-forearm.'+side,'J_Bip_'+side+'_LowerArm'),('DEF-hand.'+side,'J_Bip_'+side+'_Hand'),('DEF-thigh.'+side,'J_Bip_'+side+'_UpperLeg'),('DEF-shin.'+side,'J_Bip_'+side+'_LowerLeg'),('DEF-foot.'+side,'J_Bip_'+side+'_Foot'),('DEF-toe.'+side,'J_Bip_'+side+'_ToeBase')]
old=bpy.data.actions.get('walk_pro')
if old:bpy.data.actions.remove(old)
act=bpy.data.actions.new('walk_pro');dst.animation_data.action=act
align=Quaternion(Vector((0,0,1)),math.pi)
for frame in range(0,23):
    bpy.context.scene.frame_set(frame)
    for bone in dst.pose.bones:
        bone.rotation_mode='QUATERNION';bone.rotation_quaternion=Quaternion((1,0,0,0));bone.location=(0,0,0);bone.scale=(1,1,1)
    orientations={}
    for srcname,dstname in mapping:
        s=src.pose.bones[srcname]; d=dst.pose.bones[dstname]
        delta=s.matrix.to_quaternion() @ s.bone.matrix_local.to_quaternion().inverted()
        world_delta=align @ delta @ align.inverted()
        desired=world_delta @ d.bone.matrix_local.to_quaternion()
        parent=d.bone.parent
        if parent:
            rest_parent=parent.matrix_local.to_quaternion();parent_pose=orientations.get(parent.name,rest_parent)
            d.rotation_quaternion=(rest_parent.inverted()@d.bone.matrix_local.to_quaternion()).inverted() @ parent_pose.inverted() @ desired
        else:d.rotation_quaternion=d.bone.matrix_local.to_quaternion().inverted() @ desired
        orientations[dstname]=desired
        d.keyframe_insert(data_path='rotation_quaternion',frame=frame,group=dstname)
        if dstname=='J_Bip_C_Head':
            d.scale=(1.6,1.6,1.6);d.keyframe_insert(data_path='scale',frame=frame,group=dstname)
    # Translate hips by source's animated offset, scaled to the target stature.
    sh=src.pose.bones['DEF-hips']; hip=dst.pose.bones['J_Bip_C_Hips']
    displacement=align @ (sh.matrix.translation-sh.bone.matrix_local.translation)
    # Keep the animation in place; the game owns horizontal movement.
    displacement.x=0;displacement.y=0
    hip.location=hip.bone.matrix_local.to_3x3().inverted() @ displacement
    hip.keyframe_insert(data_path='location',frame=frame,group=hip.name)
dst.animation_data.action=act;bpy.context.scene.frame_set(0)
print('retarget candidate created')
