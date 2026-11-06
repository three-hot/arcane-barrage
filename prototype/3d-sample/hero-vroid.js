import { GLTFLoader } from '../style-lab/jsm/loaders/GLTFLoader.js';

// Animation is visual only; the scene owns movement and projectile behavior.
export function createHero(THREE) {
  const group = new THREE.Group(), figure = new THREE.Group();
  group.add(figure); figure.rotation.y = Math.PI;
  let mixer, current, idle, walk, castAction, hand;
  const cloakParts = [];
  let cloakClock = 0, cloakMotion = 0;
  let castTime = 0, casting = false, released = false, onRelease = null, queued = null;
  // Exported cast releases on frame 11 at 24 fps (10/24 seconds).
  const releaseTime = 10 / 24;
  const options = new URLSearchParams(location.search);
  const asset = options.has('previous_mage') ? './hero-assets/mage-refined.glb' : options.has('old_style') ? './hero-assets/mage-professional-run.glb' : options.has('old_run') ? './hero-assets/mage-final.glb' : options.has('natural') ? './hero-assets/mage-natural-run.glb' : './hero-assets/mage-anime-rounded.glb';
  const ready = new GLTFLoader().loadAsync(new URL(asset, import.meta.url).href).then(gltf => {
    figure.add(gltf.scene);
    gltf.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // All three skinned meshes use the same model-space bind coordinates.
    // Keep immutable originals so the deformation never accumulates.
    for (const name of ['Cloak', 'Cloak_left_trim', 'Cloak_right_trim', 'Cloak_sigil_frame', 'Cloak_sigil_core', 'Cloak_sigil_upper', 'Cloak_sigil_lower']) {
      const part = gltf.scene.getObjectByName(name);
      if (!part || !part.isSkinnedMesh || !part.geometry?.attributes.position) continue;
      part.geometry = part.geometry.clone();
      const position = part.geometry.attributes.position;
      position.setUsage(THREE.DynamicDrawUsage);
      cloakParts.push({ geometry: part.geometry, position, base: new Float32Array(position.array) });
      part.frustumCulled = false;
    }
    hand = gltf.scene.getObjectByName('J_Bip_R_Hand');
    mixer = new THREE.AnimationMixer(gltf.scene);
    const clip = name => { const c = gltf.animations.find(a => a.name === name); if (!c) throw new Error(`Missing ${name} animation`); return mixer.clipAction(c); };
    idle = clip('idle'); walk = clip('walk');
    if (!options.has('old_run') && !options.has('natural')) walk.timeScale = .72;
    const castSource = gltf.animations.find(a => a.name === 'cast');
    if (!castSource) throw new Error('Missing cast animation');
    const upper = castSource.clone();
    // Only rotation tracks above the hips participate in the additive cast.
    // Idle/walk keeps full control of the pelvis and legs throughout.
    upper.tracks = upper.tracks.filter(track =>
      /^J_Bip_(?:C_(?:Spine|Chest|UpperChest|Neck|Head)|[LR]_(?:Shoulder|UpperArm|LowerArm|Hand|Thumb[123]|Index[123]|Middle[123]|Ring[123]|Little[123]))\.quaternion$/.test(track.name));
    if (!upper.tracks.length) throw new Error('Cast animation has no upper-body tracks');
    THREE.AnimationUtils.makeClipAdditive(upper, 0, upper, 24);
    castAction = mixer.clipAction(upper);
    castAction.setLoop(THREE.LoopOnce, 1); castAction.clampWhenFinished = true;
    current = idle; idle.play();
    return group;
  });
  function transition(next, fade = .12) {
    if (!next || current === next) return;
    if (current) current.fadeOut(fade);
    next.reset().fadeIn(fade).play(); current = next;
  }
  function animateCloak(dt, moving) {
    cloakClock += dt;
    const intensity = casting ? .8 : moving ? 1 : .12;
    cloakMotion += (intensity - cloakMotion) * (1 - Math.exp(-7 * dt));
    // Pin the upper seam and smoothly increase the bend toward the hem.
    const back = cloakMotion * (.025 + .016 * Math.sin(cloakClock * 7));
    const side = cloakMotion * .018 * Math.sin(cloakClock * 5.5);
    for (const part of cloakParts) {
      const { position, base, geometry } = part;
      for (let i = 0; i < position.count; i++) {
        const k = i * 3, w = Math.max(0, Math.min(1, (1.38 - base[k + 1]) / .705));
        const bend = w * w;
        position.setXYZ(i, base[k] + side * bend, base[k + 1], base[k + 2] + back * bend);
      }
      position.needsUpdate = true;
      geometry.computeVertexNormals();
    }
  }
  function startCast(callback) {
    casting = true; released = false; castTime = 0; onRelease = callback;
    castAction.reset().setEffectiveWeight(1).fadeIn(.08).play();
  }
  return {
    group, ready,
    update(dt, moving = false, direction) {
      dt = Math.max(0, Math.min(dt || 0, .1));
      if (direction && Number.isFinite(direction.x) && Number.isFinite(direction.z) && Math.hypot(direction.x, direction.z) > .001) {
        const target = Math.atan2(direction.x, direction.z), diff = Math.atan2(Math.sin(target - group.rotation.y), Math.cos(target - group.rotation.y));
        group.rotation.y += diff * Math.min(1, dt * 12);
      }
      if (!mixer) return;
      transition(moving ? walk : idle);
      if (casting) castTime += dt;
      mixer.update(dt);
      animateCloak(dt, moving);
      if (casting && !released && castTime >= Math.min(releaseTime, castAction.getClip().duration)) {
        released = true;
        const origin = new THREE.Vector3();
        if (hand) hand.getWorldPosition(origin);
        else origin.copy(group.position).add(new THREE.Vector3(0, 1.2, 0));
        if (onRelease) onRelease(origin);
      }
      if (casting && castTime >= castAction.getClip().duration) {
        casting = false;
        if (queued) { const next = queued; queued = null; startCast(next); }
        else castAction.fadeOut(.12);
      }
    },
    cast(callback) {
      if (!castAction) return false;
      const release = typeof callback === 'function' ? callback : () => {};
      if (casting) queued = release; else startCast(release);
      return true;
    }
  };
}
