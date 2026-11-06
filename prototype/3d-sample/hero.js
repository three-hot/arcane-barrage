import { GLTFLoader } from '../style-lab/jsm/loaders/GLTFLoader.js';

// Kenney Mini Characters (CC0), with original 3D wizard costume and staff.
// group is ground anchored; +Z is the character's forward direction.
export function createHero(THREE) {
  const group = new THREE.Group();
  const figure = new THREE.Group();
  group.add(figure);
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .8, ...extra });
  const cloth = mat(0x783b35), dark = mat(0x40282c), trim = mat(0xd4ad63, { metalness: .25 });
  const leather = mat(0x5c352c), hair = mat(0x49312b), gem = mat(0x65d9e9, { emissive: 0x16819a, emissiveIntensity: .5, roughness: .3 });
  const mesh = (geometry, material, parent, x, y, z) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  let mixer, current, idle, walk, attack, clock = 0, castLeft = 0;
  const ready = new GLTFLoader().loadAsync(new URL('./hero-assets/wizard-sculpt-v6.glb', import.meta.url).href).then(gltf => {
    const model = gltf.scene;
    model.scale.setScalar(2.15);
    // Re-anchor the elongated rig at ground level.
    figure.position.y = -.06;
    figure.add(model);
    model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const torso = model.getObjectByName('torso');
    const head = model.getObjectByName('head');
    const arm = model.getObjectByName('arm-right');
    const leftArm = model.getObjectByName('arm-left');
    const leftLeg = model.getObjectByName('leg-left');
    const rightLeg = model.getObjectByName('leg-right');
    if (!torso || !head || !arm || !leftArm || !leftLeg || !rightLeg) throw new Error('Wizard skeleton is missing required bones');

    // Preserve the original animated rig while lengthening the body and legs.
    // Lengthen the legs and torso while keeping the animated pose tracks aligned.
    for (const bone of [torso, leftLeg, rightLeg]) bone.position.y += .17625 * 1.05;
    leftLeg.scale.set(.82, 2.05, .82);
    rightLeg.scale.set(.82, 2.05, .82);
    torso.scale.set(.78, 1.55, .8);
    // The source model has oversized mitten hands; reduce both arms with them.
    for (const limb of [arm, leftArm]) limb.scale.set(.52, .85, .52);
    // Cancel inherited torso stretch so the head stays uniformly scaled.
    head.scale.set(.49 / .78, .49 / 1.55, .49 / .8);

    // Tailored flared coat, waist sash and back mantle follow the animated torso.
    const coat = mesh(new THREE.CylinderGeometry(.12, .135, .105, 12, 1), cloth, torso, 0, .072, 0);
    const coatHem = mesh(new THREE.CylinderGeometry(.133, .137, .014, 12), trim, torso, 0, .019, 0);
    mesh(new THREE.CylinderGeometry(.137, .15, .038, 12), leather, torso, 0, .085, 0);
    const panel = mesh(new THREE.BoxGeometry(.075, .085, .013), dark, torso, 0, .065, .128);
    panel.rotation.x = -.14;
    mesh(new THREE.OctahedronGeometry(.034, 0), gem, torso, 0, .12, .137);
    // Solid cape hangs on the back and remains visible from side and rear.
    const cape = mesh(new THREE.CylinderGeometry(.125, .145, .13, 12, 1, false, Math.PI * .12, Math.PI * .76), dark, torso, 0, .06, -.025);
    cape.rotation.y = Math.PI;

    // Hair, brim, band and bent multi-piece pointed hat attach to head bone.
    // Hair and facial features are part of the Blender model.
    // The sculpted hair is the silhouette: no oversized pointed hat.

    // Staff is rigidly attached to the animated right arm.
    const staff = new THREE.Group(); staff.position.set(-.105, -.09, .025); arm.add(staff);
    staff.scale.set(1 / .52, 1 / .85, 1 / .52);
    staff.rotation.z = -.12;
    mesh(new THREE.CylinderGeometry(.013, .018, .66, 9), leather, staff, 0, .16, 0);
    mesh(new THREE.CylinderGeometry(.021, .021, .05, 10), trim, staff, 0, .39, 0);
    const crystal = mesh(new THREE.OctahedronGeometry(.075, 0), gem, staff, 0, .52, 0);
    crystal.scale.set(.8, 1.35, .8);
    mesh(new THREE.TorusGeometry(.07, .008, 6, 16), trim, staff, 0, .49, 0).rotation.x = Math.PI / 2;

    mixer = new THREE.AnimationMixer(model);
    // Animation clips carry scale and position tracks for every bone. Apply the
    // proportion changes to the tracks too, otherwise mixer.update overwrites
    // the bind-pose adjustments as soon as playback starts.
    const multipliers = {
      'torso': [.78, 1.55, .8], 'leg-left': [.82, 2.05, .82], 'leg-right': [.82, 2.05, .82],
      'arm-left': [.52, .85, .52], 'arm-right': [.52, .85, .52],
      'head': [.49 / .78, .49 / 1.55, .49 / .8]
    };
    const find = name => {
      const source = gltf.animations.find(a => a.name === name);
      if (!source) return null;
      const clip = source.clone();
      for (const track of clip.tracks) {
        const split = track.name.lastIndexOf('.');
        const bone = track.name.slice(0, split).split('/').pop();
        const property = track.name.slice(split + 1);
        if (property === 'scale' && multipliers[bone]) {
          for (let i = 0; i < track.values.length; i++) track.values[i] *= multipliers[bone][i % 3];
        }
        if (property === 'position' && ['torso', 'leg-left', 'leg-right'].includes(bone)) {
          for (let i = 1; i < track.values.length; i += 3) track.values[i] += .17625 * 1.05;
        }
      }
      return clip;
    };
    if (!find('idle') || !find('walk') || !find('holding-right-shoot')) throw new Error('Wizard animation clips missing');
    idle = mixer.clipAction(find('idle')); walk = mixer.clipAction(find('walk'));
    attack = mixer.clipAction(find('holding-right-shoot'));
    attack.setLoop(THREE.LoopOnce, 1); attack.clampWhenFinished = true;
    idle.play(); current = idle;
    return group;
  });
  function transition(next) {
    if (!next || current === next) return;
    if (current) current.fadeOut(.12);
    next.reset().fadeIn(.12).play(); current = next;
  }
  return {
    group, ready,
    update(dt, moving = false, direction) {
      dt = Math.max(0, Math.min(dt || 0, .1)); clock += dt;
      if (direction && Number.isFinite(direction.x) && Number.isFinite(direction.z) && Math.hypot(direction.x, direction.z) > .001) {
        const target = Math.atan2(direction.x, direction.z);
        const diff = Math.atan2(Math.sin(target - group.rotation.y), Math.cos(target - group.rotation.y));
        group.rotation.y += diff * Math.min(1, dt * 12);
      }
      if (castLeft > 0) { castLeft = Math.max(0, castLeft - dt); }
      if (mixer) { if (castLeft <= 0) transition(moving ? walk : idle); mixer.update(dt); }
    },
    cast() {
      if (!attack) return;
      castLeft = Math.min(.55, attack.getClip().duration);
      if (current === attack) { attack.reset().play(); } else transition(attack);
    }
  };
}

