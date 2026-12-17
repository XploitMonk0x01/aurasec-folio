/* The walk-mode court authored in Blender (scripts/blender/build-night-scene.py)
   and exported as walk-env/night-temple.glb. The module loader next to the
   diorama reads the GLB; the result is converted to this page's r149 classes
   so the walk scene keeps one renderer and one three build. Wind sway, leaf
   flutter, drifting fireflies and falling petals are glTF clips merged into
   one mixer. */
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const API = window.NightTemple = {
  ready: false,
  error: null,
  scene: null,
  mixer: null,
  clip: null,
  treeColliders: []
};
const waiting = [];
API.onReady = function (fn) {
  if (API.ready) fn(API); else waiting.push(fn);
};
API.update = function (dt) {
  if (API.mixer) API.mixer.update(dt);
};

function convert(gltf, R) {
  const mats = new Map();
  const geos = new Map();

  function material(src) {
    if (!src) return new R.MeshBasicMaterial({ color: 0x808080 });
    if (mats.has(src)) return mats.get(src);
    const out = src.isMeshBasicMaterial ? new R.MeshBasicMaterial() : new R.MeshStandardMaterial();
    out.name = src.name || '';
    if (src.color) out.color.setRGB(src.color.r, src.color.g, src.color.b);
    if (out.emissive && src.emissive) {
      out.emissive.setRGB(src.emissive.r, src.emissive.g, src.emissive.b);
    }
    if (out.emissiveIntensity !== undefined) out.emissiveIntensity = src.emissiveIntensity ?? 1;
    if (out.roughness !== undefined) out.roughness = src.roughness ?? 1;
    if (out.metalness !== undefined) out.metalness = src.metalness ?? 0;
    out.side = R.DoubleSide;
    out.transparent = !!src.transparent;
    out.opacity = src.opacity ?? 1;
    out.depthWrite = src.depthWrite !== false;
    out.depthTest = src.depthTest !== false;
    out.fog = src.fog !== false;
    out.toneMapped = src.toneMapped !== false;
    out.vertexColors = !!src.vertexColors;
    out.flatShading = !!src.flatShading;
    out.needsUpdate = true;
    mats.set(src, out);
    return out;
  }

  function geometry(src) {
    if (geos.has(src)) return geos.get(src);
    const g = new R.BufferGeometry();
    for (const k in src.attributes) {
      const a = src.attributes[k];
      if (a.isInterleavedBufferAttribute) {
        const arr = new Float32Array(a.count * a.itemSize);
        for (let i = 0; i < a.count; i++) {
          for (let j = 0; j < a.itemSize; j++) arr[i * a.itemSize + j] = a.getComponent(i, j);
        }
        g.setAttribute(k, new R.BufferAttribute(arr, a.itemSize, !!a.normalized));
      } else {
        g.setAttribute(k, new R.BufferAttribute(a.array, a.itemSize, !!a.normalized));
      }
    }
    if (src.index) {
      g.setIndex(new R.BufferAttribute(src.index.array, src.index.itemSize, !!src.index.normalized));
    }
    for (const k in src.morphAttributes) {
      g.morphAttributes[k] = src.morphAttributes[k].map(a =>
        new R.BufferAttribute(a.array, a.itemSize, !!a.normalized));
    }
    g.morphTargetsRelative = !!src.morphTargetsRelative;
    if (src.groups && src.groups.length) {
      for (const grp of src.groups) g.addGroup(grp.start, grp.count, grp.materialIndex);
    }
    g.computeBoundingSphere();
    g.computeBoundingBox();
    geos.set(src, g);
    return g;
  }

  function node(src) {
    let out;
    if (src.isMesh) {
      out = new R.Mesh(geometry(src.geometry), material(src.material));
      /* blades, petals and falling leaves only receive shadows; drawing 360
         of them into the shadow map buys nothing visible */
      out.castShadow = !/^(Grass|FallingLeaf|Lily|MaplePetals)/.test(src.name || '');
      out.receiveShadow = true;
      out.updateMorphTargets();
      if (out.morphTargetInfluences) out.morphTargetInfluences.fill(0);
    } else {
      out = new R.Group();
    }
    out.name = src.name || '';
    out.position.set(src.position.x, src.position.y, src.position.z);
    out.quaternion.set(src.quaternion.x, src.quaternion.y, src.quaternion.z, src.quaternion.w);
    out.scale.set(src.scale.x, src.scale.y, src.scale.z);
    out.visible = src.visible !== false;
    for (const child of src.children) out.add(node(child));
    return out;
  }

  const root = new R.Group();
  root.name = 'BlenderNightTemple';
  root.position.set(0, 0, 0);
  root.quaternion.set(0, 0, 0, 1);
  root.scale.set(1, 1, -1); /* glTF flips Blender Y into Z; the game keeps Z = Blender Y */
  for (const child of gltf.scene.children) root.add(node(child));

  const tracks = [];
  for (const clip of gltf.animations) {
    for (const t of clip.tracks) {
      const times = t.times;
      const values = t.values;
      if (t.name.endsWith('.quaternion')) tracks.push(new R.QuaternionKeyframeTrack(t.name, times, values));
      else if (t.name.endsWith('.position') || t.name.endsWith('.scale')) tracks.push(new R.VectorKeyframeTrack(t.name, times, values));
      else tracks.push(new R.NumberKeyframeTrack(t.name, times, values));
    }
  }
  let clip = null, mixer = null;
  if (tracks.length) {
    clip = new R.AnimationClip('NightTemple', gltf.animations.reduce((m, c) => Math.max(m, c.duration), 0), tracks);
    mixer = new R.AnimationMixer(root);
    mixer.clipAction(clip).setLoop(R.LoopRepeat, Infinity).play();
  }

  root.traverse(o => {
    if (o.type !== 'Group' || o.name.indexOf('MapleTree_') !== 0) return;
    const s = o.scale.x || 1;
    API.treeColliders.push({ x: o.position.x, z: -o.position.z, r: 0.55 * s });
  });

  return { root, mixer, clip };
}

(async function () {
  try {
    const R = window.THREE;
    if (!R) throw new Error('three r149 global missing');
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(new URL('./night-temple.glb', import.meta.url).href);
    const out = convert(gltf, R);
    API.scene = out.root;
    API.mixer = out.mixer;
    API.clip = out.clip;
    API.ready = true;
    while (waiting.length) waiting.shift()(API);
    window.dispatchEvent(new CustomEvent('nighttemple-ready'));
  } catch (err) {
    API.error = err;
    console.warn('[night-temple] Blender scene failed to load; walk court keeps its procedural fallback', err);
  }
})();
