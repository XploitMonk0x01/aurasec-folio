/**
 * Authors public/landing-pages/watch/sentinel.glb — the temple sentinel that
 * stands in the "night watch" interlude.
 *
 * Hand-built rather than modelled: eleven primitives, flat-shaded, no
 * textures, one 6-second idle clip. Run with `npm run build:sentinel`.
 */
import { Document, NodeIO } from '@gltf-transform/core';

const OUT = 'public/landing-pages/watch/sentinel.glb';

/* ---------------------------------------------------------------- geometry */

/** sRGB hex → linear RGB, which is what a glTF baseColorFactor stores. */
function rgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
}

/**
 * A tapered box: bottom w0 × d0, top w1 × d1, base at y=0, centred in XZ.
 * Faces are duplicated per corner so every triangle gets its own flat normal.
 */
function prism(w0, d0, w1, d1, h) {
  const w = (a) => a / 2;
  const v = [
    [-w(w0), 0, -w(d0)], [w(w0), 0, -w(d0)], [w(w0), 0, w(d0)], [-w(w0), 0, w(d0)],
    [-w(w1), h, -w(d1)], [w(w1), h, -w(d1)], [w(w1), h, w(d1)], [-w(w1), h, w(d1)],
  ];
  const quads = [
    [4, 5, 6, 7], // top
    [3, 2, 1, 0], // bottom
    [0, 1, 5, 4], // back  (-z)
    [2, 3, 7, 6], // front (+z)
    [3, 0, 4, 7], // left  (-x)
    [1, 2, 6, 5], // right (+x)
  ];
  return build(v, quads);
}

/** A cone: radius r at the base, apex at y=h, `seg` sides. */
function cone(r, h, seg) {
  const verts = [[0, h, 0]];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    verts.push([Math.cos(a) * r, 0, Math.sin(a) * r]);
  }
  const quads = [];
  for (let i = 0; i < seg; i++) quads.push([i + 1, ((i + 1) % seg) + 1, 0]);
  quads.push(Array.from({ length: seg }, (_, i) => seg - i)); // base fan
  return build(verts, quads);
}

/**
 * Turns corner lists into flat-shaded position/normal/index triples. Triangle
 * winding is corrected per face against an interior point, so a face can never
 * end up inside-out regardless of how it was listed.
 */
function build(verts, faces) {
  const centre = verts.reduce((a, v) => [a[0] + v[0] / verts.length, a[1] + v[1] / verts.length, a[2] + v[2] / verts.length], [0, 0, 0]);
  const pos = [], nrm = [], idx = [];

  const tri = (a, b, c) => {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    n = n.map((x) => x / len);
    const mid = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    const outward = (mid[0] - centre[0]) * n[0] + (mid[1] - centre[1]) * n[1] + (mid[2] - centre[2]) * n[2];
    /* glTF front faces are counter-clockwise. If the normal came out pointing
       inward, the vertex order has to be swapped as well — reversing only the
       normal leaves every face back-facing and the renderer culls the side the
       camera can see, so what shows is the inside of the box, lit from
       wherever that happens to face. */
    if (outward < 0) { n = n.map((x) => -x); [b, c] = [c, b]; }
    const base = pos.length / 3;
    pos.push(...a, ...b, ...c);
    nrm.push(...n, ...n, ...n);
    idx.push(base, base + 1, base + 2);
  };

  for (const f of faces) {
    if (f.length === 3) tri(verts[f[0]], verts[f[1]], verts[f[2]]);
    else { tri(verts[f[0]], verts[f[1]], verts[f[2]]); tri(verts[f[0]], verts[f[2]], verts[f[3]]); }
  }
  return { pos, nrm, idx, tris: idx.length / 3 };
}

/* ------------------------------------------------------------------ document */

const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('Sentinel');

function mesh(name, geo, hex, { rough = 0.85, metal = 0.0 } = {}) {
  const position = doc.createAccessor(`${name}_POSITION`).setType('VEC3').setArray(new Float32Array(geo.pos)).setBuffer(buffer);
  const normal = doc.createAccessor(`${name}_NORMAL`).setType('VEC3').setArray(new Float32Array(geo.nrm)).setBuffer(buffer);
  const index = doc.createAccessor(`${name}_INDEX`).setType('SCALAR').setArray(new Uint16Array(geo.idx)).setBuffer(buffer);
  const material = doc
    .createMaterial(name)
    .setBaseColorFactor([...rgb(hex), 1])
    .setRoughnessFactor(rough)
    .setMetallicFactor(metal);
  const prim = doc.createPrimitive().setAttribute('POSITION', position).setAttribute('NORMAL', normal).setIndices(index).setMaterial(material);
  return doc.createMesh(name).addPrimitive(prim);
}

const node = (name, meshRef, [x, y, z], rotZ = 0) => {
  const n = doc.createNode(name).setTranslation([x, y, z]);
  if (rotZ) n.setRotation([0, 0, Math.sin(rotZ / 2), Math.cos(rotZ / 2)]);
  if (meshRef) n.setMesh(meshRef);
  return n;
};

/* Physically based, so albedo is not a paint colour: a 0.07-linear slate is
   almost black once a single moonlit key hits it, and the only thing left on
   screen is the rim's colour. These mid values read as deep slate in the
   court, because the light — not the material — is doing the darkening. */
const INK = '#66748a'; // robe
const INK_DEEP = '#39424f'; // boots, hat
const BONE = '#e9efe7'; // porcelain mask
const VERMILION = '#e0231c'; // the sash

const boots = mesh('Boots', prism(0.17, 0.22, 0.15, 0.19, 0.16), INK_DEEP, { rough: 0.95 });
const shin = mesh('Shin', prism(0.15, 0.18, 0.13, 0.16, 0.5), INK, { rough: 0.9 });
const hakama = mesh('Hakama', prism(0.5, 0.38, 0.38, 0.3, 0.42), INK, { rough: 0.88 });
const torsoMesh = mesh('Torso', prism(0.38, 0.3, 0.46, 0.3, 0.34), INK);
const sash = mesh('Sash', prism(0.42, 0.32, 0.42, 0.32, 0.055), VERMILION, { rough: 0.7 });
const sleeve = mesh('Sleeve', prism(0.13, 0.16, 0.1, 0.13, 0.34), INK, { rough: 0.9 });
const neck = mesh('Neck', prism(0.09, 0.09, 0.09, 0.09, 0.07), INK_DEEP);
const skull = mesh('Skull', prism(0.22, 0.2, 0.2, 0.19, 0.24), INK_DEEP, { rough: 0.75 });
const mask = mesh('Mask', prism(0.14, 0.018, 0.12, 0.018, 0.13), BONE, { rough: 0.45, metal: 0.05 });
const kasa = mesh('Kasa', cone(0.37, 0.21, 16), INK_DEEP, { rough: 0.82 });

const root = doc.createNode('Sentinel');
scene.addChild(root);

root.addChild(node('BootL', boots, [-0.12, 0, 0.012]));
root.addChild(node('BootR', boots, [0.12, 0, 0.012]));
root.addChild(node('ShinL', shin, [-0.12, 0.16, 0]));
root.addChild(node('ShinR', shin, [0.12, 0.16, 0]));
root.addChild(node('Hakama', hakama, [0, 0.6, 0]));

const torso = node('Torso', torsoMesh, [0, 1.0, 0]);
root.addChild(torso);
torso.addChild(node('Sash', sash, [0, 0.03, 0]));
/* a prism grows upward from its own base, so an arm seated at the torso's base
   (the hip) and 0.34 tall ends at the shoulder */
torso.addChild(node('ArmL', sleeve, [-0.272, -0.01, 0], 0.06));
torso.addChild(node('ArmR', sleeve, [0.272, -0.01, 0], -0.06));

const head = node('Head', null, [0, 0.34, 0]);
torso.addChild(head);
head.addChild(node('Neck', neck, [0, -0.055, 0]));
head.addChild(node('Skull', skull, [0, 0.045, 0]));
head.addChild(node('Mask', mask, [0, 0.1, 0.102])); // proud of the skull, or it is buried in it
head.addChild(node('Kasa', kasa, [0, 0.3, 0]));

/* ---------------------------------------------------------------- idle clip
   Five keys over six seconds: the torso leans a few degrees and comes back,
   the head answers a beat later. Enough for a mixer to be doing real work,
   small enough that a guard reading it stays still. */

const quatZ = (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
const quatX = (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];
const times = new Float32Array([0, 1.5, 3, 4.5, 6]);

const sway = new Float32Array([...quatZ(0), ...quatZ(0.02), ...quatZ(0), ...quatZ(-0.02), ...quatZ(0)]);
const nod = new Float32Array([...quatX(0), ...quatX(0.03), ...quatX(0), ...quatX(-0.02), ...quatX(0)]);

const input = doc.createAccessor('IdleTime').setType('SCALAR').setArray(times).setBuffer(buffer);
const swayOut = doc.createAccessor('IdleSway').setType('VEC4').setArray(sway).setBuffer(buffer);
const nodOut = doc.createAccessor('IdleNod').setType('VEC4').setArray(nod).setBuffer(buffer);

/* glTF allows a name on the animation but not on its samplers and channels,
   so those are created unnamed — the validator flags them otherwise. */
const swaySampler = doc.createAnimationSampler().setInput(input).setOutput(swayOut).setInterpolation('LINEAR');
const nodSampler = doc.createAnimationSampler().setInput(input).setOutput(nodOut).setInterpolation('LINEAR');

doc.createAnimation('Idle')
  .addSampler(swaySampler)
  .addSampler(nodSampler)
  .addChannel(doc.createAnimationChannel().setTargetNode(torso).setTargetPath('rotation').setSampler(swaySampler))
  .addChannel(doc.createAnimationChannel().setTargetNode(head).setTargetPath('rotation').setSampler(nodSampler));

/* ------------------------------------------------------------------- write */

await new NodeIO().write(OUT, doc);

const tris = [boots, shin, hakama, torsoMesh, sash, sleeve, neck, skull, mask, kasa]
  .reduce((n, m) => n + m.listPrimitives()[0].getIndices().getCount() / 3, 0);
console.log(`wrote ${OUT} — ${doc.getRoot().listNodes().length} nodes, ${tris} triangles, ${doc.getRoot().listAnimations().length} clip`);
