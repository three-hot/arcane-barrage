import { GLTFLoader } from '../style-lab/jsm/loaders/GLTFLoader.js';

// Kenney Mini Characters (CC0), with original 3D wizard costume and staff.
// group is ground anchored; +Z is the character's forward direction.
export function createHero(THREE) {
  const group = new THREE.Group();
  const figure = new THREE.Group();
  group.add(figure);
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .8, ...extra });
  const cloth = mat(0x244b67), dark = mat(0x17344c), trim = mat(0xd4ad63, { metalness: .35 });
  const leather = mat(0x5c352c), hair = mat(0x49312b), gem = mat(0x65d9e9, { emissive: 0x16819a, emissiveIntensity: .5, roughness: .3 });
  const mesh = (geometry, material, parent, x, y, z) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  let mixer, current, idle, walk, attack, clock = 0, castLeft = 0;
  const ready = new GLTFLoader().loadAsync(new URL('./hero-assets/character-male-a.glb', import.meta.url).href).then(gltf => {
    const model = gltf.scene;
    // After reshaping, the head-to-foot height is about 1.55 units.
    model.scale.setScalar(2.15);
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
    // In bind pose: hip .17625*1.7 + neck .167*1.65 = .5752;
    // head .328075*.45 = .1476, giving .7228/.1476 = 4.90 heads.
    // Raising the hip by the added leg length keeps the soles at ground level.
    for (const bone of [torso, leftLeg, rightLeg]) bone.position.y += .17625 * .7;
    leftLeg.scale.y = rightLeg.scale.y = 1.7;
    torso.scale.y = 1.65;
    // The source model has oversized mitten hands; reduce both arms with them.
    for (const limb of [arm, leftArm]) limb.scale.set(.62, .85, .62);
    // Cancel inherited torso stretch so the head stays uniformly scaled.
    head.scale.set(.45, .45 / 1.65, .45);

    // Tailored flared coat, waist sash and back mantle follow the animated torso.
    const coat = mesh(new THREE.CylinderGeometry(.12, .15, .16, 12, 1), cloth, torso, 0, .045, 0);
    const coatHem = mesh(new THREE.CylinderGeometry(.147, .154, .014, 12), trim, torso, 0, -.035, 0);
    mesh(new THREE.CylinderGeometry(.137, .15, .038, 12), leather, torso, 0, .085, 0);
    const panel = mesh(new THREE.BoxGeometry(.075, .12, .013), dark, torso, 0, .045, .138);
    panel.rotation.x = -.14;
    mesh(new THREE.OctahedronGeometry(.034, 0), gem, torso, 0, .12, .137);
    // Solid cape hangs on the back and remains visible from side and rear.
    const cape = mesh(new THREE.CylinderGeometry(.125, .155, .17, 12, 1, false, Math.PI * .12, Math.PI * .76), dark, torso, 0, .035, -.025);
    cape.rotation.y = Math.PI;

    // Hair, brim, band and bent multi-piece pointed hat attach to head bone.
    const hairBack = mesh(new THREE.SphereGeometry(.193, 18, 12, 0, Math.PI * 2, 0, Math.PI * .65), hair, head, 0, .155, -.025);
    hairBack.scale.set(1.03, 1.06, .98);
    // Existing face is retained; move hair shell back so face stays visible.
    hairBack.position.z = -.075;
    mesh(new THREE.CylinderGeometry(.235, .245, .027, 24), dark, head, 0, .315, 0);
    mesh(new THREE.CylinderGeometry(.13, .19, .11, 18), cloth, head, 0, .375, 0);
    mesh(new THREE.CylinderGeometry(.139, .155, .028, 18), trim, head, 0, .345, 0);
    const tip = mesh(new THREE.ConeGeometry(.14, .28, 18), cloth, head, -.035, .55, 0);
    tip.rotation.z = .26;
    const buckle = mesh(new THREE.BoxGeometry(.048, .04, .012), trim, head, 0, .35, .153);

    // Staff is rigidly attached to the animated right arm.
    const staff = new THREE.Group(); staff.position.set(-.105, -.09, .025); arm.add(staff);
    staff.scale.set(1 / .62, 1 / .85, 1 / .62);
    staff.rotation.z = -.12;
    mesh(new THREE.CylinderGeometry(.013, .018, .66, 9), leather, staff, 0, .16, 0);
    mesh(new THREE.CylinderGeometry(.021, .021, .05, 10), trim, staff, 0, .39, 0);
    const crystal = mesh(new THREE.OctahedronGeometry(.075, 0), gem, staff, 0, .52, 0);
    crystal.scale.set(.8, 1.35, .8);
    mesh(new THREE.TorusGeometry(.07, .008, 6, 16), trim, staff, 0, .49, 0).rotation.x = Math.PI / 2;

    mixer = new THREE.AnimationMixer(model);
    const find = name => gltf.animations.find(a => a.name === name);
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

