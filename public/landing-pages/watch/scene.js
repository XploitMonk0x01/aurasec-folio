/**
 * The night watch — the interlude diorama in kage.html.
 *
 * A 3D scene built from the three building blocks the work is made of:
 * a renderer and a loop (three.js scene setup), a lit stone court (PBR
 * materials and a shadow-casting key), and one glTF asset with an idle clip
 * (GLTFLoader + AnimationMixer). Nothing here is decorative only: the sentinel
 * is a real GLB, the lantern is a real light, and both respond to a pointer.
 *
 * The module owns one canvas inside #watch, renders only while that section is
 * on screen, and stays silent when the reader has asked for less motion.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const stage = document.querySelector('.watch-stage');
const canvas = document.querySelector('#watch-gl');

if (stage && canvas) init(stage, canvas);

function init(stage, canvas) {
  /* ---------------------------------------------------------- 1 · renderer */
  const COURT = 0x080b11; // the court's own night — not the page's, so the two
                         // scenes stay separable without a hard border
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
  renderer.setClearColor(COURT, 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  /* ------------------------------------------------------------ 2 · scene */
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COURT);
  scene.fog = new THREE.FogExp2(COURT, 0.115);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 40);
  camera.position.set(2.5, 1.62, 4.7);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0.14, 0.86, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.enableZoom = false; // the wheel belongs to the page
  controls.minPolarAngle = 1.16;
  controls.maxPolarAngle = 1.58;
  controls.minDistance = 2.1;
  controls.maxDistance = 5.0;
  controls.rotateSpeed = 0.55;
  controls.autoRotate = !REDUCE;
  controls.autoRotateSpeed = 0.42;
  canvas.style.touchAction = 'pan-y'; // a thumb can still scroll past the court

  /* ----------------------------------------------------------- 3 · lights */
  /* Night is one cool source and a lot of blue-black. The moon is the key, the
     rim is the page's own vermilion from behind, and the hemisphere does the
     work an environment map would — there is no HDR file on this page and one
     would outweigh the whole scene. The lantern supplies the only warmth. */
  scene.add(new THREE.HemisphereLight(0x33465f, 0x0a0806, 0.5));

  const key = new THREE.DirectionalLight(0xd9e4ff, 3.8);
  key.position.set(2.5, 3.3, 3.0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 9;
  key.shadow.camera.left = -2.2;
  key.shadow.camera.right = 2.2;
  key.shadow.camera.top = 2.6;
  key.shadow.camera.bottom = -1.2;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.015;
  scene.add(key);
  scene.add(key.target);

  const rim = new THREE.DirectionalLight(0xe0231c, 2.4); // vermilion backlight
  rim.position.set(-2.3, 1.6, -1.9);
  scene.add(rim);

  /* a cool bounce off the left wall: without a second direction the guard is
     a silhouette with one lit edge, which reads as flat rather than modelled */
  const fill = new THREE.DirectionalLight(0x7f9ec4, 0.9);
  fill.position.set(-2.8, 1.2, 2.6);
  scene.add(fill);

  /* ---------------------------------------------------------- 4 · the court */
  const stone = new THREE.MeshStandardMaterial({ color: 0x2b323c, roughness: 0.94, metalness: 0.02 });
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.14, 0.15, 48), stone);
  dais.position.y = -0.075;
  dais.receiveShadow = true;
  scene.add(dais);

  /* a floor that dissolves into the fog, so the court has no visible edge */
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(3.4, 64),
    new THREE.MeshStandardMaterial({ color: 0x171c24, roughness: 1, metalness: 0 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.152;
  floor.receiveShadow = true;
  scene.add(floor);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.19, 1.205, 96),
    new THREE.MeshBasicMaterial({ color: 0xe0231c, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -0.148;
  scene.add(ring);

  /* -------------------------------------------------------- 5 · the lantern
     A tōrō built from five primitives, standing where a guard would keep it.
     Clicking it relights the court — the one gesture in the chapter. */
  const lantern = new THREE.Group();
  lantern.name = 'Lantern';
  lantern.position.set(0.6, 0, 0.5);

  const iron = new THREE.MeshStandardMaterial({ color: 0x10151c, roughness: 0.86, metalness: 0.15 });
  const glow = new THREE.MeshStandardMaterial({
    color: 0x140a06,
    emissive: new THREE.Color(0xff7a3c),
    emissiveIntensity: 2.4,
    roughness: 0.5,
  });

  const addPart = (geometry, material, y, rotY = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    lantern.add(mesh);
    return mesh;
  };

  addPart(new THREE.BoxGeometry(0.26, 0.09, 0.26), iron, 0.045);
  addPart(new THREE.CylinderGeometry(0.045, 0.055, 0.34, 12), iron, 0.26);

  /* The firebox is four corner posts, not a box: a solid one buries the
     glowing pane and the lantern reads as a black chimney. */
  const post = new THREE.BoxGeometry(0.035, 0.23, 0.035);
  for (const [px, pz] of [[-0.115, -0.115], [0.115, -0.115], [0.115, 0.115], [-0.115, 0.115]]) {
    const corner = addPart(post, iron, 0.54);
    corner.position.x = px;
    corner.position.z = pz;
  }
  addPart(new THREE.BoxGeometry(0.25, 0.025, 0.25), iron, 0.425);
  const lamp = addPart(new THREE.BoxGeometry(0.155, 0.15, 0.155), glow, 0.545);
  lamp.name = 'Lamp';
  lamp.castShadow = false;
  addPart(new THREE.ConeGeometry(0.25, 0.17, 4), iron, 0.755, Math.PI / 4);
  scene.add(lantern);

  /* short range on purpose: the lantern lights the stone around it and gilds
     one side of the guard, and is not allowed to become the key light */
  const lanternLight = new THREE.PointLight(0xff8a4c, 3.0, 2.2, 2);
  lanternLight.position.set(0.6, 0.62, 0.5);
  scene.add(lanternLight);

  /* ------------------------------------------------------ 6 · the sentinel
     One asset, one clip. Loader code stays this short only because the GLB
     ships uncompressed and single-buffer — no decoder paths to serve.

     The mixer is rooted on the loaded scene, not on a stand-in: bindings are
     resolved by walking the root's descendants, so a dummy root animates
     nothing at all. */
  let mixer = null;
  let sentinel = null;

  new GLTFLoader()
    .loadAsync(new URL('./sentinel.glb', import.meta.url).href)
    .then((gltf) => {
      sentinel = gltf.scene;
      sentinel.traverse((node) => {
        if (!node.isMesh) return;
        node.castShadow = true;
        node.receiveShadow = false;
      });
      scene.add(sentinel);

      /* Blender exports one clip per animated node — the torso's sway and the
         head's nod — so every clip plays, not just the first. */
      if (gltf.animations.length) {
        mixer = new THREE.AnimationMixer(sentinel);
        gltf.animations.forEach((clip) => mixer.clipAction(clip).play());
        mixer.setTime(0.6); // open on the clip already breathing
      }

      stage.dataset.state = 'ready';
      canvas.classList.add('is-ready');
      window.__watch = { renderer, scene, camera, get mixer() { return mixer; }, sentinel };
      renderer.render(scene, camera);
    })
    .catch((err) => {
      stage.dataset.state = 'error';
      console.warn('[watch] sentinel failed to load', err);
    });

  /* ----------------------------------------------------- 7 · pointer + loop
     A click on the lantern dims the only warm light in the frame. The lerp
     runs in the loop so the change reads as a flame guttering, not a toggle. */
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let lit = 1;
  let litTarget = 1;

  const pick = (event) => {
    const box = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(lantern.children, false).length > 0;
  };

  canvas.addEventListener('pointerdown', (event) => {
    if (pick(event)) litTarget = litTarget > 0.5 ? 0.06 : 1;
  });
  canvas.addEventListener('pointermove', (event) => {
    canvas.style.cursor = pick(event) ? 'pointer' : '';
  });
  canvas.addEventListener('pointerleave', () => {
    canvas.style.cursor = '';
  });

  const timer = new THREE.Timer();
  timer.connect(document);

  let visible = false;
  const observer = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !REDUCE) controls.autoRotate = true;
    },
    { rootMargin: '120px' }
  );
  observer.observe(stage);

  /* The canvas is a boxed rectangle in a long page, so it follows its own
     element rather than the window. */
  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  renderer.setAnimationLoop(() => {
    if (!visible) return;
    timer.update();
    const dt = Math.min(Math.max(timer.getDelta(), 0), 0.1);

    mixer?.update(dt);

    lit += (litTarget - lit) * Math.min(1, dt * 6);
    lanternLight.intensity = 3.0 * lit;
    glow.emissiveIntensity = 0.08 + 2.4 * lit;
    ring.material.opacity = 0.04 + 0.18 * lit;

    /* a watch flame never holds still */
    if (!REDUCE) lanternLight.intensity *= 0.94 + Math.sin(timer.getElapsed() * 7.3) * 0.03 + Math.sin(timer.getElapsed() * 2.1) * 0.02;

    if (sentinel) sentinel.position.y = Math.sin(timer.getElapsed() * 0.9) * 0.004;

    controls.update();
    renderer.render(scene, camera);
  });
}
