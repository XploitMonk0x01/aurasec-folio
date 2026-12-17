(function (root) {
  'use strict';

  var W = root.WalkEnv = root.WalkEnv || {};
  var U = W.utils;

  var HERO_TREES = [
    [-9.8, -1.8],
    [9.6, -1.2],
    [-10.5, -10.8],
    [10.4, -11.2],
    [-11.4, 7.6],
    [11.2, 6.8],
    [-12.4, -19.5],
    [12.6, -18.8]
  ];

  var LAMP_SPOTS = [
    [-2.95, 10.2], [2.95, 10.2],
    [-2.95, 3.2],  [2.95, 3.2],
    [-2.95, -3.8], [2.95, -3.8],
    [7.4, -7.0],   [-7.6, -5.2]
  ];

  var CAIRN_SPOTS = [
    { x: -6.4, z: -3.9, tiers: 6, scale: 1.05, jizo: true },
    { x:  6.2, z: -5.4, tiers: 6, scale: 1.00, jizo: true },
    { x: -5.9, z:  6.1, tiers: 5, scale: 0.88, jizo: false },
    { x:  5.9, z:  5.2, tiers: 5, scale: 0.90, jizo: false }
  ];

  var _state = {
    grassUniforms: null,
    groundUniforms: null,
    ownsGrassUT: false,
    ownsGroundUT: false,
    fireflies: null,
    mist: null
  };

  function resolveCtx(ctx) {
    ctx = ctx || {};
    var K = ctx.K || (typeof window !== 'undefined' && window.__kage) || {};
    var WORLD = ctx.WORLD || K.WORLD || {};
    var G = ctx.G || {};
    var isLow = ctx.isLow !== undefined ? !!ctx.isLow : (ctx.low !== undefined ? !!ctx.low : !!K.LOW);
    var reduce = ctx.REDUCE !== undefined ? !!ctx.REDUCE : (ctx.reduce !== undefined ? !!ctx.reduce : false);
    var renderer = ctx.renderer || K.renderer || null;
    var uT = ctx.uT || WORLD.uT || null;
    return { K: K, WORLD: WORLD, G: G, isLow: isLow, reduce: reduce, renderer: renderer, uT: uT };
  }

  function stairHalfWidth(z) {
    var stStep = Math.max(0, Math.min(U.STAIR.STEPS - 1, (U.STAIR.Z0 - z) / U.STAIR.RUN - 0.5));
    return (U.STAIR.W + (U.STAIR.STEPS - stStep) * 0.052) * 0.5;
  }

  function clearObstacles(x, z) {
    if (U.clearEmber(x, z)) return true;
    if (z <= -10.75 && z >= -33.3 && Math.abs(x) < stairHalfWidth(z) + 0.96) return true;
    if (Math.hypot(x, z - 9.0) < 1.35) return true;
    if (Math.abs(x - 2.556) < 0.95 && Math.abs(z + 8.6) < 0.95) return true;
    if (Math.abs(x + 2.556) < 0.95 && Math.abs(z + 8.6) < 0.95) return true;
    for (var i = 0; i < LAMP_SPOTS.length; i++) {
      if (Math.hypot(x - LAMP_SPOTS[i][0], z - LAMP_SPOTS[i][1]) < 1.05) return true;
    }
    return false;
  }

  function nearHeroTrunk(x, z, radius) {
    for (var i = 0; i < HERO_TREES.length; i++) {
      if (Math.hypot(x - HERO_TREES[i][0], z - HERO_TREES[i][1]) < radius) return true;
    }
    return false;
  }

  function nearHeroCanopy(x, z) {
    for (var i = 0; i < HERO_TREES.length; i++) {
      if (Math.hypot(x - HERO_TREES[i][0], z - HERO_TREES[i][1]) < 2.8) return true;
    }
    return false;
  }

  function nearCairn(x, z, radius) {
    for (var i = 0; i < CAIRN_SPOTS.length; i++) {
      if (Math.hypot(x - CAIRN_SPOTS[i].x, z - CAIRN_SPOTS[i].z) < radius) return true;
    }
    return false;
  }

  /* ================= procedural textures ================= */
  function texSlatePavers() {
    var W2 = 512, H2 = 512, n = U.noise(311);
    var c = U.cvs(W2, H2), x = U.ctx(c);
    var h = U.cvs(W2, H2), hx = U.ctx(h);
    var r = U.cvs(W2, H2), rx = U.ctx(r);

    x.fillStyle = '#070d12'; x.fillRect(0, 0, W2, H2);
    hx.fillStyle = '#151515'; hx.fillRect(0, 0, W2, H2);
    rx.fillStyle = '#e8e8e8'; rx.fillRect(0, 0, W2, H2);

    var rows = 6, cols = 6, rh = H2 / rows, cw = W2 / cols;
    for (var row = 0; row < rows; row++) {
      var shift = (row % 2) * (cw * 0.5);
      for (var col = -1; col <= cols; col++) {
        var wrapCol = ((col % cols) + cols) % cols;
        var br = U.rnd(909 + row * 97 + wrapCol * 31);
        var bx = col * cw + shift, by = row * rh;
        var pad = 4.0 + br() * 2.4;
        var tone = 0.78 + br() * 0.44;
        var sr = Math.round(23 * tone), sg = Math.round(35 * tone), sb = Math.round(45 * tone);
        var sx = bx + pad, sy = by + pad, bw = cw - pad * 2, bh = rh - pad * 2;

        x.fillStyle = 'rgb(' + sr + ',' + sg + ',' + sb + ')';
        x.fillRect(sx, sy, bw, bh);

        /* carved top/left bevel highlight & bottom/right joint shadow */
        x.strokeStyle = 'rgba(154,192,210,' + (0.17 + br() * 0.14).toFixed(3) + ')';
        x.lineWidth = 2.0;
        x.beginPath();
        x.moveTo(sx + 1, sy + bh - 1);
        x.lineTo(sx + 1, sy + 1);
        x.lineTo(sx + bw - 1, sy + 1);
        x.stroke();

        x.strokeStyle = 'rgba(3,7,11,0.62)';
        x.beginPath();
        x.moveTo(sx + 1, sy + bh - 1);
        x.lineTo(sx + bw - 1, sy + bh - 1);
        x.lineTo(sx + bw - 1, sy + 1);
        x.stroke();

        /* creeping moss inside mortar seams & slab corners */
        if (br() > 0.36) {
          x.fillStyle = 'rgba(26,64,43,' + (0.34 + br() * 0.28).toFixed(3) + ')';
          x.fillRect(sx - 2, sy + bh - 2, bw * (0.38 + br() * 0.52), 4.5);
        }
        if (br() > 0.58) {
          x.fillStyle = 'rgba(34,78,52,' + (0.28 + br() * 0.24).toFixed(3) + ')';
          x.fillRect(sx - 2, sy - 1, 4.5, bh * (0.34 + br() * 0.46));
        }

        /* beveled height plateau for crisp normal generation */
        var hv = Math.round(150 + br() * 64);
        hx.fillStyle = 'rgb(' + Math.round(hv * 0.72) + ',' + Math.round(hv * 0.72) + ',' + Math.round(hv * 0.72) + ')';
        hx.fillRect(sx, sy, bw, bh);
        hx.fillStyle = 'rgb(' + hv + ',' + hv + ',' + hv + ')';
        hx.fillRect(sx + 3, sy + 3, Math.max(4, bw - 6), Math.max(4, bh - 6));

        /* honed slate roughness (grayscale so .g channel matches accurately) */
        var rv = Math.round(118 + br() * 72);
        rx.fillStyle = 'rgb(' + rv + ',' + rv + ',' + rv + ')';
        rx.fillRect(sx, sy, bw, bh);

        /* quartz & mica mineral glint flecks in both albedo and roughness */
        for (var fi = 0; fi < 11; fi++) {
          var fx = sx + 3 + br() * Math.max(4, bw - 6);
          var fy = sy + 3 + br() * Math.max(4, bh - 6);
          var fsz = br() > 0.75 ? 2 : 1.5;
          var grv = Math.round(24 + br() * 34);
          rx.fillStyle = 'rgb(' + grv + ',' + grv + ',' + grv + ')';
          rx.fillRect(fx, fy, fsz, fsz);
          x.fillStyle = fi % 3 === 0
            ? 'rgba(182,212,226,' + (0.20 + br() * 0.22).toFixed(3) + ')'
            : 'rgba(148,170,182,' + (0.14 + br() * 0.16).toFixed(3) + ')';
          x.fillRect(fx, fy, fsz, fsz);
        }
      }
    }

    /* painted stone cleavage grain & hairline fractures */
    var img = x.getImageData(0, 0, W2, H2), d = img.data;
    var himg = hx.getImageData(0, 0, W2, H2), hd = himg.data;
    for (var py = 0; py < H2; py++) {
      for (var px = 0; px < W2; px++) {
        var idx = (py * W2 + px) * 4;
        var grain = U.fbm(n, px * 0.048, py * 0.048, 3, 2.1, 0.5);
        var micro = (U.fbm(n, px * 0.19 + 9.0, py * 0.19 + 5.0, 2, 2.0, 0.5) - 0.5) * 26;
        var crack = Math.abs(U.fbm(n, px * 0.07 + 21.0, py * 0.07 + 13.0, 2, 2.0, 0.5) - 0.5) < 0.022 ? -20 : 0;
        d[idx] = Math.max(0, Math.min(255, d[idx] + micro + (grain - 0.5) * 18 + crack * 0.45));
        d[idx + 1] = Math.max(0, Math.min(255, d[idx + 1] + micro + (grain - 0.44) * 22 + crack * 0.45));
        d[idx + 2] = Math.max(0, Math.min(255, d[idx + 2] + micro + (grain - 0.5) * 20 + crack * 0.45));
        var hVal = Math.max(0, Math.min(255, hd[idx] + (grain - 0.5) * 44 + crack));
        hd[idx] = hd[idx + 1] = hd[idx + 2] = hVal;
      }
    }
    x.putImageData(img, 0, 0);
    hx.putImageData(himg, 0, 0);
    return { map: c, normal: U.normFromHeight(h, 2.75), rough: r };
  }

  function texFallenLeaf() {
    var S = 128, c = U.cvs(S, S), x = U.ctx(c);
    x.clearRect(0, 0, S, S);
    x.save();
    x.translate(S * 0.5, S * 0.54);
    x.scale(S * 0.36, -S * 0.36);
    var grad = x.createRadialGradient(0, 0.18, 0.04, 0, 0.25, 1.05);
    grad.addColorStop(0, '#ffe6e8');
    grad.addColorStop(0.55, '#eb9ca4');
    grad.addColorStop(1, '#a84d59');
    x.fillStyle = grad;
    x.beginPath();
    var lobes = 5, spread = 2.34;
    for (var i = 0; i < lobes; i++) {
      var a = -spread / 2 + spread * (i / (lobes - 1)) + Math.PI / 2;
      var len = i === 2 ? 1.06 : (i === 1 || i === 3 ? 0.90 : 0.64);
      var wob = 0.15;
      x.moveTo(0, -0.04);
      x.lineTo(Math.cos(a - wob) * len * 0.50, Math.sin(a - wob) * len * 0.50);
      x.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      x.lineTo(Math.cos(a + wob) * len * 0.50, Math.sin(a + wob) * len * 0.50);
      x.closePath();
    }
    x.fill();
    x.lineWidth = 0.032;
    x.strokeStyle = 'rgba(255,232,235,0.45)';
    x.stroke();
    x.lineWidth = 0.026;
    x.strokeStyle = 'rgba(130,36,46,0.42)';
    for (var vi = 0; vi < lobes; vi++) {
      var va = -spread / 2 + spread * (vi / (lobes - 1)) + Math.PI / 2;
      var vlen = vi === 2 ? 0.85 : 0.65;
      x.beginPath();
      x.moveTo(0, -0.04);
      x.lineTo(Math.cos(va) * vlen, Math.sin(va) * vlen);
      x.stroke();
    }
    x.restore();
    return c;
  }

  function makeOrbTex(THREE, c0, c1, c2) {
    var S = 128, c = U.cvs(S, S), x = U.ctx(c);
    var g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, c0);
    g.addColorStop(0.35, c1);
    g.addColorStop(1, c2);
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
    return new THREE.CanvasTexture(c);
  }

  /* ================= custom ground geometries ================= */
  function makeCurbGeo(THREE) {
    var n = U.noise(617);
    var g = new THREE.BoxGeometry(1, 0.115, 1, 3, 2, 3);
    var p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      var edge = Math.abs(x) > 0.20 || Math.abs(z) > 0.20;
      var split = (U.fbm(n, x * 2.8 + 4.1, z * 2.4 + y * 5.0, 2, 2.0, 0.5) - 0.5) * 0.095;
      if (y > 0.02) {
        x *= 0.86 + split * 0.55;
        z *= 0.90 + split * 0.45;
        if (!edge) y += 0.012;
      } else if (edge) {
        x += split * 0.65;
        z -= split * 0.55;
      }
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
  }

  /* Weld a non-indexed sphere (seam + pole duplicates) so computeVertexNormals
     produces one continuous smooth surface — no faceted polyhedron look. */
  function weldRockGeo(THREE, g) {
    var p = g.attributes.position, idx = g.index;
    var map = {}, pos = [], remap = new Uint32Array(p.count), vc = 0;
    for (var i = 0; i < p.count; i++) {
      var k = Math.round(p.getX(i) * 4096) + ',' + Math.round(p.getY(i) * 4096) + ',' + Math.round(p.getZ(i) * 4096);
      var id = map[k];
      if (id === undefined) {
        id = map[k] = vc++;
        pos.push(p.getX(i), p.getY(i), p.getZ(i));
      }
      remap[i] = id;
    }
    var out = [];
    for (var j = 0; j < idx.count; j += 3) {
      var a = remap[idx.getX(j)], b = remap[idx.getX(j + 1)], c = remap[idx.getX(j + 2)];
      if (a !== b && b !== c && a !== c) out.push(a, b, c);
    }
    var ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    ng.setIndex(out);
    ng.computeVertexNormals();
    return ng;
  }

  function makeRockGeo(THREE, kind) {
    /* Three silhouettes instead of one scaled lump:
       0 outcrop — lobed crown, stepped sedimentary bedding shelves, buried footing
       1 slab    — chiselled rounded superquadric block for cairns and plinths
       2 cobble  — water-worn ovoid for river stones and stacked Jizo tiers */
    var U = W.utils, nA = U.noise(517 + kind * 31), nB = U.noise(733 + kind * 17), nC = U.noise(941 + kind * 7);
    var g = new THREE.SphereGeometry(1, kind === 2 ? 22 : 26, kind === 2 ? 14 : 18);
    var p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var dx = p.getX(i), dy = p.getY(i), dz = p.getZ(i);
      var x, y, z;
      if (kind === 0) {
        var r = 0.80 + 0.42 * U.fbm(nA, dx * 1.45 + 3.1, dz * 1.45 - 2.3, 3, 2.0, 0.55);
        r += 0.12 * U.fbm(nB, dy * 1.1 + dx * 0.8, dz * 1.1 + 5.2, 2, 2.0, 0.5) - 0.06;
        /* horizontal bedding: most of each layer is a flat shelf, the riser snaps in between */
        var t = (dy * r * 0.78 + 0.55) * 3.6;
        var fl = Math.floor(t), fr = t - fl;
        var stepped = (fl + Math.pow(fr, 2.3)) / 3.6 - 0.55;
        y = dy * r * 0.78 * 0.42 + stepped * 0.58;
        var shelf = 1.0 + 0.11 * Math.sin(y * 11.0 + 1.4 * U.fbm(nC, dx * 1.9, dz * 1.9, 2, 2.0, 0.5));
        x = dx * r * 1.20 * shelf;
        z = dz * r * 0.96 * shelf;
        /* pinch the underside flat so the rock sits into the moss instead of balancing on a point */
        if (y < -0.38) y = -0.38 + (y + 0.38) * 0.14;
      } else if (kind === 1) {
        var n = 5.0;
        var sr = Math.pow(Math.pow(Math.abs(dx), n) + Math.pow(Math.abs(dy), n) + Math.pow(Math.abs(dz), n), -1 / n);
        var lump = U.fbm(nA, dx * 2.3 + dy * 0.7, dz * 2.3 - dy * 0.6, 3, 2.0, 0.5);
        var edgeChip = (U.fbm(nB, dy * 3.1 + dz * 0.9, dx * 3.1 - dz * 0.5, 2, 2.0, 0.5) - 0.5) * 0.10;
        x = dx * sr * (0.94 + 0.14 * lump + edgeChip) * 1.12;
        y = dy * sr * 0.30 * (0.92 + 0.16 * U.fbm(nC, dx * 2.0, dz * 2.0, 2, 2.0, 0.5));
        z = dz * sr * (0.94 + 0.14 * (1 - lump) + edgeChip) * 0.96;
      } else {
        var rr = 1.0 + 0.15 * (U.fbm(nA, dx * 1.6 + 2.2, dz * 1.6 + dy * 1.2, 2, 2.0, 0.5) - 0.5);
        x = dx * rr * 1.08; y = dy * rr * 0.66; z = dz * rr * 0.94;
        if (y < -0.34) y = -0.34 + (y + 0.34) * 0.12;
      }
      p.setXYZ(i, x * 0.34, y * 0.34, z * 0.34);
    }
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    return weldRockGeo(THREE, g);
  }

  function makeFallenLeafGeo(THREE) {
    var g = new THREE.PlaneGeometry(0.145, 0.145, 2, 2);
    var p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var lx = p.getX(i), ly = p.getY(i);
      var r2 = (lx * lx + ly * ly) / 0.011;
      p.setZ(i, Math.min(0.022, r2 * 0.012));
    }
    g.computeVertexNormals();
    return g;
  }

  /* ================= Part 1: WalkEnv.buildGround ================= */
  function buildGround(THREE, parent, ctx) {
    var c = resolveCtx(ctx);
    var st = texSlatePavers();
    var uT = c.uT || _state.groundUniforms && _state.groundUniforms.uT || { value: 0 };
    _state.ownsGroundUT = !c.uT && !c.WORLD.uT;

    var gMat = new THREE.MeshStandardMaterial({
      map: U.tex(THREE, st.map, [24, 24], true, c.renderer),
      normalMap: U.tex(THREE, st.normal, [24, 24], false, c.renderer),
      roughnessMap: U.tex(THREE, st.rough, [24, 24], false, c.renderer),
      normalScale: new THREE.Vector2(1.08, 1.08),
      roughness: 0.78,
      metalness: 0.06,
      color: 0x778691
    });

    gMat.onBeforeCompile = function (sh) {
      sh.uniforms.uT = uT;
      sh.uniforms.uReduce = { value: c.reduce ? 1.0 : 0.0 };
      _state.groundUniforms = { uT: uT, uReduce: sh.uniforms.uReduce };

      sh.vertexShader = 'varying vec3 vGWorld;\nvarying vec3 vGViewNorm;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvGWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvGViewNorm = normalize(normalMatrix * objectNormal);'
      );

      var fragHeader = [
        'uniform float uT, uReduce;',
        'varying vec3 vGWorld;',
        'varying vec3 vGViewNorm;',
        'float gHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }',
        'float gVNoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);',
        '  return mix(mix(gHash(i), gHash(i+vec2(1.0,0.0)), u.x), mix(gHash(i+vec2(0.0,1.0)), gHash(i+vec2(1.0,1.0)), u.x), u.y); }',
        'float gFbm(vec2 p){ float v = 0.0, a = 0.5; for(int i = 0; i < 3; i++){ v += a*gVNoise(p); p *= 2.07; a *= 0.5; } return v; }',
        'float gTreeMulch(vec2 xz, vec2 c){ return 1.0 - smoothstep(0.6, 4.1, length(xz - c)); }',
        'float gLightPool(vec2 xz, vec2 c, float invR){ return exp(-length(xz - c) * invR); }'
      ].join('\n') + '\n';

      sh.fragmentShader = fragHeader + sh.fragmentShader
        .replace(
          '#include <color_fragment>',
          [
            '#include <color_fragment>',
            'float gMossN = gFbm(vGWorld.xz * 0.30 + vec2(3.1, 7.4));',
            'float gMossFine = gFbm(vGWorld.xz * 1.20 + vec2(1.7, 5.3));',
            'float gAx = abs(vGWorld.x);',
            'float gBerm = smoothstep(0.05, 0.90, vGWorld.y);',
            'float gOuterDepth = smoothstep(10.5, 24.0, gAx);',
            'float gTreeAO = clamp(',
            '  gTreeMulch(vGWorld.xz, vec2(-9.8, -1.8)) + gTreeMulch(vGWorld.xz, vec2(9.6, -1.2)) +',
            '  gTreeMulch(vGWorld.xz, vec2(-10.5, -10.8)) + gTreeMulch(vGWorld.xz, vec2(10.4, -11.2)) +',
            '  gTreeMulch(vGWorld.xz, vec2(-11.4, 7.6)) + gTreeMulch(vGWorld.xz, vec2(11.2, 6.8)) +',
            '  gTreeMulch(vGWorld.xz, vec2(-12.4, -19.5)) + gTreeMulch(vGWorld.xz, vec2(12.6, -18.8)), 0.0, 1.0);',
            /* Raked Zen gravel garden bands flanking the central courtyard walkway */
            'float gZenBand = smoothstep(2.65, 3.18, gAx) * (1.0 - smoothstep(5.35, 6.15, gAx));',
            'float gZenZ = smoothstep(-10.4, -9.1, vGWorld.z) * (1.0 - smoothstep(11.8, 13.5, vGWorld.z));',
            'float gSpurGap = (1.0 - (1.0 - smoothstep(0.8, 2.0, length(vGWorld.xz - vec2(-4.0, 1.1))))) *',
            '                 (1.0 - (1.0 - smoothstep(0.8, 2.0, length(vGWorld.xz - vec2( 4.0, -1.7))))) *',
            '                 (1.0 - (1.0 - smoothstep(0.8, 2.0, length(vGWorld.xz - vec2(-4.4, -5.8)))));',
            'float gZenMask = clamp(gZenBand * gZenZ * gSpurGap * smoothstep(0.22, 0.56, gMossN + 0.14) * (1.0 - gBerm) * (1.0 - gTreeAO * 0.85), 0.0, 1.0);',
            'float gZenWave = sin(vGWorld.x * 22.0 + sin(vGWorld.z * 0.44) * 2.2);',
            'float gRingL = sin(length(vGWorld.xz - vec2(-6.4, -3.9)) * 20.0) * (1.0 - smoothstep(1.2, 3.4, length(vGWorld.xz - vec2(-6.4, -3.9))));',
            'float gRingR = sin(length(vGWorld.xz - vec2(6.2, -5.4)) * 20.0) * (1.0 - smoothstep(1.2, 3.4, length(vGWorld.xz - vec2(6.2, -5.4))));',
            'float gRakeSin = mix(gZenWave, gRingL + gRingR, clamp(length(vec2(gRingL, gRingR)), 0.0, 0.85));',
            'float gRakeRidge = gRakeSin * 0.5 + 0.5;',
            'float gGravelGrain = gHash(floor(vGWorld.xz * 44.0));',
            'vec3 gZenCol = mix(vec3(0.017, 0.023, 0.028), vec3(0.056, 0.068, 0.078), gRakeRidge * 0.72 + gGravelGrain * 0.28);',
            'diffuseColor.rgb = mix(diffuseColor.rgb * 1.06, gZenCol, gZenMask);',
            /* Nocturnal obsidian-loam, velvet emerald moss & hillside depth darkening */
            'float gEdge = smoothstep(2.45, 6.3, gAx + (gMossN - 0.45) * 2.4);',
            'float gOutZ = smoothstep(13.2, 16.5, vGWorld.z);',
            'float gBermCover = smoothstep(0.12, 0.55, gBerm);',
            'float gMossMask = clamp(max(max(gEdge, gOutZ) * smoothstep(0.18, 0.65, gMossN + 0.16), gBermCover), 0.0, 1.0) * (1.0 - gZenMask * 0.88);',
            'float gJointMoss = smoothstep(0.54, 0.79, gMossFine) * 0.48 * (1.0 - smoothstep(0.0, 2.9, gAx)) * (1.0 - gZenMask);',
            'float gTotMoss = clamp(gMossMask + gJointMoss, 0.0, 1.0);',
            'vec3 gLoam = vec3(0.010, 0.015, 0.014);',
            'vec3 gMossCol = mix(vec3(0.014, 0.048, 0.034), vec3(0.046, 0.122, 0.078), gFbm(vGWorld.xz * 0.85));',
            'gMossCol = mix(gMossCol, gLoam, smoothstep(0.45, 0.82, gFbm(vGWorld.xz * 0.48 + vec2(9.2, 1.7))) * 0.66);',
            'gMossCol = mix(gMossCol, vec3(0.008, 0.020, 0.016), clamp(gBerm * 0.65 + gOuterDepth * 0.45, 0.0, 0.85));',
            'diffuseColor.rgb = mix(diffuseColor.rgb, gMossCol, clamp(max(gTotMoss * 0.92, gBermCover), 0.0, 1.0));',
            /* Tree-canopy crimson maple mulch AO rings */
            'vec3 gMulch = vec3(0.076, 0.015, 0.022);',
            'diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 0.38, gMulch, smoothstep(0.44, 0.84, gMossN) * 0.68), gTreeAO * 0.84);',
            /* Rainwater puddles across flat court */
            'float gPudN = gFbm(vGWorld.xz * 0.25 + vec2(11.3, 2.7));',
            'float gPudArea = step(-10.8, vGWorld.z) * (1.0 - smoothstep(7.8, 11.8, gAx)) * (1.0 - gBerm) * (1.0 - gZenMask * 0.88);',
            'float gPuddle = smoothstep(0.51, 0.65, gPudN) * gPudArea * (1.0 - gTotMoss * 0.82);',
            'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.44 + vec3(0.010, 0.024, 0.034), gPuddle);'
          ].join('\n')
        )
        .replace(
          '#include <roughnessmap_fragment>',
          [
            '#include <roughnessmap_fragment>',
            'roughnessFactor = mix(roughnessFactor, 0.90, gZenMask);',
            'roughnessFactor = mix(roughnessFactor, 0.96, gTotMoss);',
            'roughnessFactor = mix(roughnessFactor, 0.035, gPuddle);'
          ].join('\n')
        )
        .replace(
          '#include <normal_fragment_maps>',
          [
            '#include <normal_fragment_maps>',
            'vec3 gFlatViewN = normalize(vGViewNorm);',
            'normal = normalize(mix(normal, gFlatViewN, clamp(max(gTotMoss, max(gBermCover, gZenMask)), 0.0, 1.0)));',
            'float gAnimT = uT * (1.0 - uReduce);',
            'float gRipD = cos(vGWorld.x * 13.5 + vGWorld.z * 9.2 - gAnimT * 2.4) * 0.036 + sin(vGWorld.z * 17.0 - vGWorld.x * 7.0 + gAnimT * 1.9) * 0.024;',
            'vec3 gViewWaterN = normalize((viewMatrix * vec4(gRipD, 1.0, gRipD * 0.72, 0.0)).xyz);',
            'vec3 gViewZenN = normalize((viewMatrix * vec4(cos(vGWorld.x * 22.0) * 0.12 * gZenMask, 1.0, 0.0, 0.0)).xyz);',
            'normal = normalize(mix(normal, gViewZenN, gZenMask * 0.38));',
            'normal = normalize(mix(normal, gViewWaterN, gPuddle * 0.92));'
          ].join('\n')
        )
        .replace(
          '#include <emissivemap_fragment>',
          [
            '#include <emissivemap_fragment>',
            'float gRim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);',
            'float gRipple = 0.84 + 0.16 * sin(vGWorld.x * 12.5 + vGWorld.z * 9.2 - uT * 2.3 * (1.0 - uReduce));',
            'totalEmissiveRadiance += vec3(0.070, 0.155, 0.212) * gPuddle * (0.28 + 0.72 * gRim) * gRipple;',
            'float gLampPool = clamp(',
            '  gLightPool(vGWorld.xz, vec2( 0.00, -10.4), 0.18) * 0.92 +',
            '  gLightPool(vGWorld.xz, vec2(-4.80, -11.0), 0.24) * 0.55 +',
            '  gLightPool(vGWorld.xz, vec2( 4.80, -11.0), 0.24) * 0.55 +',
            '  gLightPool(vGWorld.xz, vec2( 7.40,  -7.0), 0.24) * 0.78 +',
            '  gLightPool(vGWorld.xz, vec2(-7.60,  -5.2), 0.24) * 0.78 +',
            '  gLightPool(vGWorld.xz, vec2(-2.95,  10.2), 0.34) * 0.65 +',
            '  gLightPool(vGWorld.xz, vec2( 2.95,  10.2), 0.34) * 0.65 +',
            '  gLightPool(vGWorld.xz, vec2(-2.95,   3.2), 0.34) * 0.65 +',
            '  gLightPool(vGWorld.xz, vec2( 2.95,   3.2), 0.34) * 0.65 +',
            '  gLightPool(vGWorld.xz, vec2(-2.95,  -3.8), 0.34) * 0.65 +',
            '  gLightPool(vGWorld.xz, vec2( 2.95,  -3.8), 0.34) * 0.65, 0.0, 1.35);',
            'totalEmissiveRadiance += vec3(0.30, 0.105, 0.032) * gPuddle * gLampPool * (0.72 + 0.28 * gRipple);',
            'totalEmissiveRadiance += vec3(0.036, 0.013, 0.004) * (1.0 - gPuddle) * gLampPool * (1.0 - gTotMoss * 0.55);'
          ].join('\n')
        );
    };

    var floorGeo = new THREE.PlaneGeometry(140, 140, 96, 96);
    var fp = floorGeo.attributes.position;
    for (var fi = 0; fi < fp.count; fi++) {
      var lx = fp.getX(fi), ly = fp.getY(fi);
      var wz = -ly - 18;
      var wy = U.envTerrainY(lx, wz);
      /* Keep terrain surface strictly beneath solid carved stair treads & cheek walls inside the flight footprint */
      if (Math.abs(lx) < 5.6 && wz < -11.2 && wz > -32.8) wy -= 0.16;
      fp.setZ(fi, wy);
    }
    floorGeo.computeVertexNormals();
    var floor = new THREE.Mesh(floorGeo, gMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.003, -18);
    floor.receiveShadow = true;
    parent.add(floor);

    /* Custom chiseled beveled stepping slabs + flanking irregular stone path curbing */
    var rnd = U.rnd(515), slabs = [], curbs = [];
    for (var z = 13.4; z >= -10.2; z -= 1.02) {
      var side = (Math.round(z * 2) % 2 === 0) ? -0.56 : 0.56;
      slabs.push({ x: side + (rnd() - 0.5) * 0.20, z: z + (rnd() - 0.5) * 0.10, w: 1.08 + rnd() * 0.34, d: 0.76 + rnd() * 0.24, y: 0.022, ry: (rnd() - 0.5) * 0.09 });
      if (rnd() > 0.28) {
        slabs.push({ x: -side * 0.94 + (rnd() - 0.5) * 0.22, z: z - 0.44 + (rnd() - 0.5) * 0.12, w: 0.90 + rnd() * 0.32, d: 0.68 + rnd() * 0.20, y: 0.020, ry: (rnd() - 0.5) * 0.11 });
      }
    }
    /* Stair foot threshold apron */
    [[-1.55, -10.58, 1.25], [0.0, -10.62, 1.45], [1.55, -10.58, 1.25]].forEach(function (ap) {
      slabs.push({ x: ap[0], z: ap[1], w: ap[2], d: 0.78, y: 0.022, ry: (rnd() - 0.5) * 0.03 });
    });
    /* Ember path stepping spurs */
    [[-2.25, 1.15], [-3.65, 1.08], [-4.95, 1.02], [2.25, -1.50], [3.68, -1.78], [4.95, -1.96], [-2.50, -5.62], [-4.15, -5.82], [-5.72, -5.96]].forEach(function (sp) {
      slabs.push({ x: sp[0], z: sp[1], w: 0.98 + rnd() * 0.24, d: 0.74 + rnd() * 0.18, y: 0.021, ry: (rnd() - 0.5) * 0.30 });
    });

    /* Irregular chiseled stone path curbing lining both sides of the central avenue */
    for (var cz = 13.2; cz >= -9.8; cz -= 1.08) {
      var gapLeft = Math.abs(cz - 1.1) < 1.15 || Math.abs(cz + 5.8) < 1.15 || Math.abs(cz + 8.6) < 0.95;
      var gapRight = Math.abs(cz + 1.75) < 1.15 || Math.abs(cz + 8.6) < 0.95;
      if (!gapLeft) {
        curbs.push({ x: -2.38 + (rnd() - 0.5) * 0.16, z: cz + (rnd() - 0.5) * 0.16, w: 0.36 + rnd() * 0.18, h: 0.85 + rnd() * 0.38, d: 0.78 + rnd() * 0.34, y: 0.042, ry: (rnd() - 0.5) * 0.14 });
      }
      if (!gapRight) {
        curbs.push({ x: 2.38 + (rnd() - 0.5) * 0.16, z: cz + (rnd() - 0.5) * 0.16, w: 0.36 + rnd() * 0.18, h: 0.85 + rnd() * 0.38, d: 0.78 + rnd() * 0.34, y: 0.042, ry: (rnd() - 0.5) * 0.14 });
      }
    }

    var slabMap = U.tex(THREE, st.map, [1, 1], true, c.renderer);
    var slabNorm = U.tex(THREE, st.normal, [1, 1], false, c.renderer);
    var slabRough = U.tex(THREE, st.rough, [1, 1], false, c.renderer);
    var slabMat = new THREE.MeshStandardMaterial({
      map: slabMap,
      normalMap: slabNorm,
      roughnessMap: slabRough,
      normalScale: new THREE.Vector2(1.08, 1.08),
      roughness: 0.76,
      metalness: 0.06,
      color: 0x8796a0
    });

    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
    var slabCols = [0x6e808a, 0x7b888f, 0x566c65, 0x736f68];

    var slabGeo = U.slabGeo(THREE);
    var slabInst = new THREE.InstancedMesh(slabGeo, slabMat, slabs.length);
    slabInst.receiveShadow = true; slabInst.castShadow = false;
    for (var i = 0; i < slabs.length; i++) {
      var S = slabs[i];
      p.set(S.x, S.y, S.z);
      e.set((rnd() - 0.5) * 0.02, S.ry, (rnd() - 0.5) * 0.02);
      q.setFromEuler(e); sc.set(S.w, 1, S.d);
      m4.compose(p, q, sc); slabInst.setMatrixAt(i, m4);
      col.setHex(slabCols[i % slabCols.length]); slabInst.setColorAt(i, col);
    }
    slabInst.instanceMatrix.needsUpdate = true;
    if (slabInst.instanceColor) slabInst.instanceColor.needsUpdate = true;
    parent.add(slabInst);

    var curbStoneGeo = makeCurbGeo(THREE);
    var curbStoneInst = new THREE.InstancedMesh(curbStoneGeo, slabMat, curbs.length);
    curbStoneInst.receiveShadow = true; curbStoneInst.castShadow = true;
    for (var k = 0; k < curbs.length; k++) {
      var CB = curbs[k];
      p.set(CB.x, CB.y, CB.z);
      e.set((rnd() - 0.5) * 0.04, CB.ry, (rnd() - 0.5) * 0.04);
      q.setFromEuler(e); sc.set(CB.w, CB.h, CB.d);
      m4.compose(p, q, sc); curbStoneInst.setMatrixAt(k, m4);
      col.setHex(slabCols[(k + 2) % slabCols.length]); curbStoneInst.setColorAt(k, col);
    }
    curbStoneInst.instanceMatrix.needsUpdate = true;
    if (curbStoneInst.instanceColor) curbStoneInst.instanceColor.needsUpdate = true;
    parent.add(curbStoneInst);

    /* Mossy granite boulders & stacked Jizo stone cairns — three sculpted
       silhouettes sharing one procedural stone shader (grain, lichen, moss,
       damp footing) instead of one faceted icosahedron tinted differently */
    var rockGeos = [makeRockGeo(THREE, 0), makeRockGeo(THREE, 1), makeRockGeo(THREE, 2)];
    var boulderMat = new THREE.MeshStandardMaterial({
      color: 0x5b625d,
      roughness: 0.84,
      metalness: 0.04
    });
    boulderMat.onBeforeCompile = function (sh) {
      sh.vertexShader = [
        'varying vec3 vBWorldN;',
        'varying vec3 vBWorldP;',
        'varying float vBLocalY;'
      ].join('\n') + '\n' + sh.vertexShader.replace(
        '#include <beginnormal_vertex>',
        [
          '#include <beginnormal_vertex>',
          'vec3 bObjN = objectNormal;',
          '#ifdef USE_INSTANCING',
          'vec3 bM0 = (instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz;',
          'vec3 bM1 = (instanceMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;',
          'vec3 bM2 = (instanceMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz;',
          'bObjN /= vec3(max(1e-5, dot(bM0, bM0)), max(1e-5, dot(bM1, bM1)), max(1e-5, dot(bM2, bM2)));',
          'bObjN = (instanceMatrix * vec4(bObjN, 0.0)).xyz;',
          '#endif',
          'vBWorldN = normalize((modelMatrix * vec4(bObjN, 0.0)).xyz);'
        ].join('\n')
      ).replace(
        '#include <begin_vertex>',
        [
          '#include <begin_vertex>',
          'vBLocalY = position.y;',
          'vec4 bWP = vec4(transformed, 1.0);',
          '#ifdef USE_INSTANCING',
          'bWP = instanceMatrix * bWP;',
          '#endif',
          'vBWorldP = (modelMatrix * bWP).xyz;'
        ].join('\n')
      );
      sh.fragmentShader = [
        'varying vec3 vBWorldN;',
        'varying vec3 vBWorldP;',
        'varying float vBLocalY;',
        'float bHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
        'float bNoise(vec2 p) {',
        '  vec2 i = floor(p), f = fract(p);',
        '  f = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(bHash(i), bHash(i + vec2(1.0, 0.0)), f.x), mix(bHash(i + vec2(0.0, 1.0)), bHash(i + vec2(1.0, 1.0)), f.x), f.y);',
        '}',
        'float bFbm(vec2 p) { return bNoise(p) * 0.55 + bNoise(p * 2.1 + 3.7) * 0.30 + bNoise(p * 4.3 - 1.9) * 0.15; }'
      ].join('\n') + '\n' + sh.fragmentShader
        .replace(
          '#include <color_fragment>',
          [
            '#include <color_fragment>',
            'vec2 bUv = vec2(vBWorldP.x + vBWorldP.z * 0.63, vBWorldP.z - vBWorldP.x * 0.31 + vBWorldP.y * 1.7);',
            'float bGrain = bFbm(bUv * 3.6);',
            'float bSpeck = bNoise(bUv * 24.0);',
            'diffuseColor.rgb *= 0.66 + 0.52 * bGrain + (bSpeck - 0.5) * 0.22;',
            'float bUp = clamp(vBWorldN.y, 0.0, 1.0);',
            /* sage/ochre lichen crusts catching the moon on exposed shoulders */
            'float bLichen = smoothstep(0.58, 0.70, bFbm(bUv * 2.3 + 11.0)) * smoothstep(-0.05, 0.55, vBWorldN.y);',
            'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.20, 0.13), bLichen * 0.50);',
            /* moss caps on upward faces, heaviest at the damp footing */
            'float bDamp = 1.0 - smoothstep(-0.075, 0.025, vBLocalY);',
            'float bMossN = bNoise(bUv * 2.9 + 5.0);',
            'float bMoss = smoothstep(0.34, 0.78, bUp * 0.92 + bMossN * 0.42 - 0.10 + bDamp * 0.45);',
            'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.014, 0.043, 0.026), bMoss * 0.82);',
            'diffuseColor.rgb *= mix(1.0, 0.52, bDamp * 0.85);'
          ].join('\n')
        )
        .replace(
          '#include <roughnessmap_fragment>',
          [
            '#include <roughnessmap_fragment>',
            'roughnessFactor = mix(roughnessFactor, 0.96, bMoss);',
            'roughnessFactor = mix(roughnessFactor, 0.48, bDamp * 0.80);'
          ].join('\n')
        );
    };

    var rockEntries = [];
    for (var ci = 0; ci < CAIRN_SPOTS.length; ci++) {
      var C = CAIRN_SPOTS[ci], cyBase = U.envTerrainY(C.x, C.z);
      /* Stone foundation plinth — chiselled slab */
      rockEntries.push({
        x: C.x, y: cyBase + 0.04, z: C.z,
        rx: 0, ry: rnd() * Math.PI * 2, rz: 0,
        sx: 0.92 * C.scale, sy: 0.36 * C.scale, sz: 0.88 * C.scale,
        kind: 1, hex: 0x5a625d
      });
      var stackY = cyBase + 0.12 * C.scale;
      for (var t2 = 0; t2 < C.tiers; t2++) {
        var frac = t2 / Math.max(1, C.tiers - 1);
        var ts = (0.70 - frac * 0.40) * C.scale;
        var wobX = (rnd() - 0.5) * 0.03 * C.scale, wobZ = (rnd() - 0.5) * 0.03 * C.scale;
        var isCap = C.jizo && t2 === C.tiers - 1;
        rockEntries.push({
          x: C.x + wobX, y: stackY + (isCap ? 0.06 * C.scale : 0), z: C.z + wobZ,
          rx: (rnd() - 0.5) * 0.08, ry: rnd() * Math.PI * 2, rz: (rnd() - 0.5) * 0.08,
          sx: isCap ? ts * 0.95 : ts * (0.95 + rnd() * 0.22),
          sy: isCap ? ts * 1.35 : ts * 0.52,
          sz: isCap ? ts * 0.95 : ts * (0.90 + rnd() * 0.22),
          kind: 2, hex: t2 % 2 === 0 ? 0x646a61 : 0x4b544c
        });
        stackY += ts * 0.26;
      }
    }

    var scatterCount = c.isLow ? 42 : 76;
    for (var bi = 0; bi < scatterCount; bi++) {
      var sideB = bi % 2 === 0 ? -1 : 1;
      var bz = -13.0 + (bi / scatterCount) * 27.6 + (rnd() - 0.5) * 1.4;
      var bx = sideB * (2.78 + Math.pow(rnd(), 0.78) * 11.4);
      if (clearObstacles(bx, bz) || nearHeroTrunk(bx, bz, 1.25) || nearCairn(bx, bz, 1.1)) continue;
      var bs = 0.58 + (Math.abs(bx) > 6.2 ? 1.55 : 0.78) * rnd();
      var rockKind = bi % 7 === 0 ? 1 : (bi % 7 === 1 || bi % 7 === 2 ? 2 : 0);
      rockEntries.push({
        x: bx, y: U.envTerrainY(bx, bz) + 0.02, z: bz,
        rx: (rnd() - 0.5) * 0.26, ry: rnd() * Math.PI * 2, rz: (rnd() - 0.5) * 0.26,
        sx: bs * (0.90 + rnd() * 0.45), sy: bs * (0.52 + rnd() * 0.48), sz: bs * (0.82 + rnd() * 0.42),
        kind: rockKind,
        hex: rockKind === 2 ? (bi % 2 ? 0x4a5350 : 0x3c4643) : (bi % 3 === 0 ? 0x4f5a55 : (bi % 3 === 1 ? 0x646b63 : 0x555e5a))
      });
    }

    var rockLists = [[], [], []];
    for (var rb = 0; rb < rockEntries.length; rb++) rockLists[rockEntries[rb].kind].push(rockEntries[rb]);
    var boulderInst = null;
    for (var rk = 0; rk < rockLists.length; rk++) {
      var RL = rockLists[rk];
      if (!RL.length) continue;
      boulderInst = new THREE.InstancedMesh(rockGeos[rk], boulderMat, RL.length);
      boulderInst.receiveShadow = true; boulderInst.castShadow = true;
      for (var ri = 0; ri < RL.length; ri++) {
        var RE = RL[ri];
        p.set(RE.x, RE.y, RE.z);
        e.set(RE.rx, RE.ry, RE.rz);
        q.setFromEuler(e); sc.set(RE.sx, RE.sy, RE.sz);
        m4.compose(p, q, sc); boulderInst.setMatrixAt(ri, m4);
        col.setHex(RE.hex); boulderInst.setColorAt(ri, col);
      }
      boulderInst.instanceMatrix.needsUpdate = true;
      if (boulderInst.instanceColor) boulderInst.instanceColor.needsUpdate = true;
      parent.add(boulderInst);
    }

    /* Dense wind-drifted fallen maple petal carpets gathered around trunks and step edges */
    var gPetN = c.isLow ? 900 : 2400;
    var gPetGeo = makeFallenLeafGeo(THREE);
    var gPetMat = new THREE.MeshStandardMaterial({
      map: U.tex(THREE, texFallenLeaf(), null, true, c.renderer),
      transparent: false,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.60,
      metalness: 0.0,
      emissive: 0x3e0914,
      emissiveIntensity: 0.46
    });
    var gPetInst = new THREE.InstancedMesh(gPetGeo, gPetMat, gPetN);
    var pCols = [0xc92c3e, 0xf25b66, 0x8f1a2b, 0xff8286, 0x6b0f1d];
    var pTreeBound = Math.floor(gPetN * 0.58);
    var pStepBound = Math.floor(gPetN * 0.84);

    for (var pi = 0; pi < gPetN; pi++) {
      var px2, py2, pz2;
      if (pi < pTreeBound) {
        var tb = HERO_TREES[pi % HERO_TREES.length];
        var ta = rnd() * Math.PI * 2;
        var tr = 0.55 + Math.pow(rnd(), 0.72) * 3.6;
        /* wind-drifted crescent bias (+x, +z downwind) */
        px2 = tb[0] + Math.cos(ta) * tr + 0.45 * rnd();
        pz2 = tb[1] + Math.sin(ta) * tr + 0.35 * rnd();
        py2 = U.envTerrainY(px2, pz2) + 0.018 + rnd() * 0.012;
      } else if (pi < pStepBound) {
        /* wind-drifted carpets tucked along stair step edges & cheek borders */
        var stIdx = Math.floor(rnd() * 34);
        pz2 = U.STAIR.Z0 - (stIdx + 0.14 + rnd() * 0.25) * U.STAIR.RUN;
        var halfStW = (U.STAIR.W + (U.STAIR.STEPS - stIdx) * 0.052) * 0.5;
        var edgeBand = rnd() > 0.25;
        px2 = edgeBand
          ? (rnd() > 0.5 ? 1 : -1) * (halfStW - 0.15 - rnd() * 1.15)
          : (rnd() - 0.5) * (halfStW * 1.7);
        py2 = U.groundY(pz2) + 0.014 + rnd() * 0.010;
      } else {
        /* gathered along stepping slab & curb edges */
        px2 = (rnd() > 0.5 ? 1 : -1) * (1.85 + rnd() * 1.15);
        pz2 = -10.5 + rnd() * 24.0;
        py2 = U.envTerrainY(px2, pz2) + (Math.abs(px2) < 2.45 ? 0.045 : 0.020) + rnd() * 0.012;
      }
      p.set(px2, py2, pz2);
      e.set(-Math.PI / 2 + (rnd() - 0.5) * 0.38, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.38);
      q.setFromEuler(e);
      var ps = 0.76 + rnd() * 1.08;
      sc.set(ps, ps, ps);
      m4.compose(p, q, sc); gPetInst.setMatrixAt(pi, m4);
      col.setHex(pCols[pi % pCols.length]); gPetInst.setColorAt(pi, col);
    }
    gPetInst.instanceMatrix.needsUpdate = true;
    if (gPetInst.instanceColor) gPetInst.instanceColor.needsUpdate = true;
    gPetInst.receiveShadow = true;
    parent.add(gPetInst);

    return { floor: floor, slabInst: slabInst, curbStoneInst: curbStoneInst, boulderInst: boulderInst, petalInst: gPetInst };
  }

  /* ================= Part 2: Botanical geometries (aMode 0..4, zero alphaTest) ================= */
  function tagFloraMode(THREE, g, mode) {
    var arr = new Float32Array(g.attributes.position.count);
    arr.fill(mode);
    g.setAttribute('aMode', new THREE.BufferAttribute(arr, 1));
    return g;
  }

  function makeGrassTuftGeo(THREE) {
    /* 9-blade curved anime meadow grass tuft with tapered pointed apices */
    var segs = 4, blades = [
      { ang: 0.00, lean: 0.17, h: 0.72, w: 0.044, ox:  0.00, oz:  0.00 },
      { ang: 0.70, lean: 0.24, h: 0.52, w: 0.036, ox:  0.04, oz:  0.02 },
      { ang: 1.40, lean: 0.21, h: 0.62, w: 0.040, ox: -0.02, oz:  0.04 },
      { ang: 2.10, lean: 0.27, h: 0.44, w: 0.033, ox: -0.05, oz:  0.02 },
      { ang: 2.80, lean: 0.23, h: 0.56, w: 0.038, ox: -0.04, oz: -0.03 },
      { ang: 3.50, lean: 0.19, h: 0.76, w: 0.042, ox:  0.01, oz: -0.04 },
      { ang: 4.20, lean: 0.26, h: 0.40, w: 0.032, ox:  0.04, oz: -0.03 },
      { ang: 4.90, lean: 0.22, h: 0.64, w: 0.039, ox:  0.05, oz:  0.01 },
      { ang: 5.60, lean: 0.29, h: 0.35, w: 0.030, ox: -0.01, oz:  0.05 }
    ];
    var pos = [], nor = [], uv = [], idx = [], vo = 0;
    for (var b = 0; b < blades.length; b++) {
      var B = blades[b], ca = Math.cos(B.ang), sa = Math.sin(B.ang);
      var rx = ca, rz = -sa, fx = sa, fz = ca;
      for (var s = 0; s <= segs; s++) {
        var t = s / segs, w = B.w * (1 - t * 0.94), bend = B.lean * t * t, y = B.h * (t - 0.08 * t * t);
        var cx = B.ox + fx * bend, cz = B.oz + fz * bend;
        var ny = 0.86, nx = fx * 0.30, nz = fz * 0.30, nl = Math.hypot(nx, ny, nz);
        if (s === segs) {
          pos.push(cx, y, cz); nor.push(nx / nl, ny / nl, nz / nl); uv.push(0.5, 1.0);
        } else {
          pos.push(cx - rx * w, y, cz - rz * w, cx + rx * w, y, cz + rz * w);
          /* splayed per-edge normals fake a folded blade: a single flat
             normal across the ribbon read as paper under the key light */
          var lx2 = nx / nl - rx * 0.62, lz2 = nz / nl - rz * 0.62;
          var rX2 = nx / nl + rx * 0.62, rZ2 = nz / nl + rz * 0.62;
          nor.push(lx2, ny / nl, lz2, rX2, ny / nl, rZ2);
          uv.push(0.0, t, 1.0, t);
        }
      }
      for (var k = 0; k < segs - 1; k++) {
        var i0 = vo + k * 2, i1 = i0 + 1, i2 = i0 + 2, i3 = i0 + 3;
        idx.push(i0, i1, i3, i0, i3, i2);
      }
      var topBase = vo + (segs - 1) * 2;
      idx.push(topBase, topBase + 1, topBase + 2);
      vo += segs * 2 + 1;
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return tagFloraMode(THREE, g, 0);
  }

  function makeFernGeo(THREE) {
    /* Finely serrated 8-frond woodland sword-fern rosette */
    var segs = 10, pos = [], nor = [], uv = [], idx = [], vo = 0;
    for (var f = 0; f < 8; f++) {
      var ang = (f / 8) * Math.PI * 2 + (f % 2) * 0.22;
      var fx = Math.cos(ang), fz = Math.sin(ang), rx = -fz, rz = fx;
      var len = f % 2 === 0 ? 0.58 : 0.44, rise = f % 2 === 0 ? 0.32 : 0.42;
      for (var s = 0; s <= segs; s++) {
        var t = s / segs, notch = (s % 2 === 1) ? 1.0 : 0.40;
        var w = (0.008 + Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.056) * notch;
        var rad = len * t, y = Math.sin(t * 2.25) * rise * 0.65 + t * 0.06;
        var cx = fx * rad, cz = fz * rad;
        var nx = fx * 0.25, ny = 0.94, nz = fz * 0.25, nl = Math.hypot(nx, ny, nz);
        if (s === segs) {
          pos.push(cx, y, cz); nor.push(nx / nl, ny / nl, nz / nl); uv.push(0.5, 1.0);
        } else {
          pos.push(cx - rx * w, y - 0.015, cz - rz * w, cx + rx * w, y - 0.015, cz + rz * w);
          nor.push(nx / nl, ny / nl, nz / nl, nx / nl, ny / nl, nz / nl);
          uv.push(0.0, t, 1.0, t);
        }
      }
      for (var k = 0; k < segs - 1; k++) {
        var i0 = vo + k * 2, i1 = i0 + 1, i2 = i0 + 2, i3 = i0 + 3;
        idx.push(i0, i1, i3, i0, i3, i2);
      }
      var tb = vo + (segs - 1) * 2;
      idx.push(tb, tb + 1, tb + 2);
      vo += segs * 2 + 1;
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return tagFloraMode(THREE, g, 1);
  }

  function makeReedGeo(THREE) {
    /* Wispy 5-stalk golden-taupe Susuki pampas plumes with crossed feathered plume fins */
    var segs = 7, reeds = [
      { ang: 0.35, lean: 0.40, h: 1.32, ox:  0.00, oz:  0.00 },
      { ang: 1.65, lean: 0.48, h: 1.14, ox: -0.04, oz:  0.03 },
      { ang: 2.95, lean: 0.44, h: 1.24, ox:  0.03, oz:  0.04 },
      { ang: 4.20, lean: 0.38, h: 1.08, ox: -0.03, oz: -0.04 },
      { ang: 5.35, lean: 0.50, h: 1.20, ox:  0.04, oz: -0.02 }
    ];
    var pos = [], nor = [], uv = [], idx = [], vo = 0;
    for (var b = 0; b < reeds.length; b++) {
      var B = reeds[b], fx = Math.sin(B.ang), fz = Math.cos(B.ang), rx = fz, rz = -fx;
      for (var fin = 0; fin < 2; fin++) {
        var dirX = fin === 0 ? rx : fx, dirZ = fin === 0 ? rz : fz;
        var sStart = fin === 0 ? 0 : 4;
        for (var s = sStart; s <= segs; s++) {
          var t = s / segs;
          var plume = t >= 0.62 ? Math.sin(((t - 0.62) / 0.38) * Math.PI) : 0;
          var w = (fin === 0 ? 0.010 * (1 - t * 0.45) : 0.003) + plume * (fin === 0 ? 0.018 : 0.014);
          var bend = B.lean * t * t, y = B.h * (t - 0.14 * t * t);
          var cx = B.ox + fx * bend, cz = B.oz + fz * bend;
          var nx = fx * 0.3, ny = 0.9, nz = fz * 0.3, nl = Math.hypot(nx, ny, nz);
          if (s === segs) {
            pos.push(cx, y, cz); nor.push(nx / nl, ny / nl, nz / nl); uv.push(0.5, 1.0);
          } else {
            pos.push(cx - dirX * w, y, cz - dirZ * w, cx + dirX * w, y, cz + dirZ * w);
            nor.push(nx / nl, ny / nl, nz / nl, nx / nl, ny / nl, nz / nl);
            uv.push(0.0, t, 1.0, t);
          }
        }
        var segCount = segs - sStart;
        for (var k = 0; k < segCount - 1; k++) {
          var i0 = vo + k * 2, i1 = i0 + 1, i2 = i0 + 2, i3 = i0 + 3;
          idx.push(i0, i1, i3, i0, i3, i2);
        }
        var tb = vo + (segCount - 1) * 2;
        idx.push(tb, tb + 1, tb + 2);
        vo += segCount * 2 + 1;
      }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return tagFloraMode(THREE, g, 2);
  }

  function makeSpiderLilyGeo(THREE) {
    /* Deep crimson Higanbana spider-lily: crossed jade scape, 6 recurved petals & 6 slender curling stamens */
    var pos = [], nor = [], uv = [], idx = [], vo = 0;
    for (var st = 0; st < 2; st++) {
      var a = st * Math.PI * 0.5, rx = Math.cos(a) * 0.011, rz = Math.sin(a) * 0.011;
      pos.push(-rx, 0, -rz, rx, 0, rz, -rx * 0.7, 0.43, -rz * 0.7, rx * 0.7, 0.43, rz * 0.7);
      for (var k = 0; k < 4; k++) nor.push(0, 0.5, 0.86);
      uv.push(0, 0, 1, 0, 0, 0.48, 1, 0.48);
      idx.push(vo, vo + 1, vo + 3, vo, vo + 3, vo + 2);
      vo += 4;
    }
    for (var p = 0; p < 6; p++) {
      var pa = (p / 6) * Math.PI * 2, fx = Math.cos(pa), fz = Math.sin(pa), rx2 = -fz, rz2 = fx;
      var segs = 3;
      for (var s = 0; s <= segs; s++) {
        var t = s / segs, rad = 0.015 + t * 0.145, py = 0.42 + Math.sin(t * 2.3) * 0.088 - t * t * 0.045;
        var pw = 0.018 * (1 - t * 0.78);
        var px = fx * rad, pz = fz * rad;
        if (s === segs) {
          pos.push(px, py, pz); nor.push(fx * 0.3, 0.95, fz * 0.3); uv.push(0.5, 1.0);
        } else {
          pos.push(px - rx2 * pw, py, pz - rz2 * pw, px + rx2 * pw, py, pz + rz2 * pw);
          nor.push(fx * 0.3, 0.95, fz * 0.3, fx * 0.3, 0.95, fz * 0.3);
          uv.push(0, 0.58 + t * 0.42, 1, 0.58 + t * 0.42);
        }
      }
      for (var k2 = 0; k2 < segs - 1; k2++) {
        var i0 = vo + k2 * 2, i1 = i0 + 1, i2 = i0 + 2, i3 = i0 + 3;
        idx.push(i0, i1, i3, i0, i3, i2);
      }
      var tb = vo + (segs - 1) * 2; idx.push(tb, tb + 1, tb + 2);
      vo += segs * 2 + 1;

      /* Slender arching stamen whisker */
      var sa = pa + 0.32, sfx = Math.cos(sa), sfz = Math.sin(sa), srx = -sfz, srz = sfx;
      for (var ss = 0; ss <= 2; ss++) {
        var st2 = ss / 2, srad = 0.012 + st2 * 0.19, spy = 0.43 + st2 * 0.14 + Math.sin(st2 * Math.PI) * 0.05;
        var sw = 0.0045 * (1 - st2 * 0.75);
        if (ss === 2) {
          pos.push(sfx * srad, spy, sfz * srad); nor.push(0, 1, 0); uv.push(0.5, 1.0);
        } else {
          pos.push(sfx * srad - srx * sw, spy, sfz * srad - srz * sw, sfx * srad + srx * sw, spy, sfz * srad + srz * sw);
          nor.push(0, 1, 0, 0, 1, 0);
          uv.push(0, 0.65 + st2 * 0.35, 1, 0.65 + st2 * 0.35);
        }
      }
      idx.push(vo, vo + 1, vo + 3, vo, vo + 3, vo + 2, vo + 2, vo + 3, vo + 4);
      vo += 5;
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return tagFloraMode(THREE, g, 3);
  }

  function makeStarMossGeo(THREE) {
    /* Cushion of 5 tiny moss stalks crowned with 4-pointed star florets (zero alphaTest) */
    var stems = [
      { ox:  0.00, oz:  0.00, h: 0.14, lean: 0.02, ang: 0.2 },
      { ox:  0.06, oz:  0.03, h: 0.11, lean: 0.04, ang: 1.4 },
      { ox: -0.05, oz:  0.05, h: 0.12, lean: 0.04, ang: 2.6 },
      { ox: -0.04, oz: -0.05, h: 0.10, lean: 0.03, ang: 3.9 },
      { ox:  0.05, oz: -0.04, h: 0.13, lean: 0.04, ang: 5.1 }
    ];
    var pos = [], nor = [], uv = [], idx = [], vo = 0;
    for (var i = 0; i < stems.length; i++) {
      var S = stems[i], fx = Math.cos(S.ang), fz = Math.sin(S.ang), rx = -fz, rz = fx;
      var tx = S.ox + fx * S.lean, ty = S.h, tz = S.oz + fz * S.lean;
      /* Slender moss stem (uv.y: 0.0 -> 0.52) */
      pos.push(S.ox - rx * 0.007, 0, S.oz - rz * 0.007, S.ox + rx * 0.007, 0, S.oz + rz * 0.007,
               tx - rx * 0.005, ty, tz - rz * 0.005, tx + rx * 0.005, ty, tz + rz * 0.005);
      for (var n = 0; n < 4; n++) nor.push(0, 0.6, 0.8);
      uv.push(0, 0, 1, 0, 0, 0.52, 1, 0.52);
      idx.push(vo, vo + 1, vo + 3, vo, vo + 3, vo + 2);
      vo += 4;
      /* 4-pointed star floret crown (uv.y: 0.62 -> 1.0) */
      for (var p = 0; p < 4; p++) {
        var pa = S.ang + p * Math.PI * 0.5, pfx = Math.cos(pa), pfz = Math.sin(pa), prx = -pfz, prz = pfx;
        var tipR = 0.036, midR = 0.015, hw = 0.009;
        pos.push(
          tx, ty, tz,
          tx + pfx * midR - prx * hw, ty + 0.008, tz + pfz * midR - prz * hw,
          tx + pfx * midR + prx * hw, ty + 0.008, tz + pfz * midR + prz * hw,
          tx + pfx * tipR, ty + 0.016, tz + pfz * tipR
        );
        for (var k = 0; k < 4; k++) nor.push(pfx * 0.25, 0.94, pfz * 0.25);
        uv.push(0.5, 0.62, 0.0, 0.80, 1.0, 0.80, 0.5, 1.0);
        idx.push(vo, vo + 1, vo + 2, vo + 1, vo + 3, vo + 2);
        vo += 4;
      }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return tagFloraMode(THREE, g, 4);
  }

  /* ================= Part 2: WalkEnv.buildGrass & updateFlora ================= */
  function buildGrass(THREE, parent, ctx) {
    var c = resolveCtx(ctx);
    var uT = c.uT || (_state.groundUniforms && _state.groundUniforms.uT) || { value: 0 };
    _state.ownsGrassUT = !c.uT && !c.WORLD.uT;

    var grassUniforms = {
      uT: uT,
      uReduce: { value: c.reduce ? 1.0 : 0.0 },
      uPlayerPos: { value: new THREE.Vector3(0, 0, 13.6) }
    };
    c.G.grassUniforms = grassUniforms;
    _state.grassUniforms = grassUniforms;

    var rnd = U.rnd(2026), n = U.noise(808);
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();

    /* ONE unified MeshStandardMaterial shader across all 5 flora modes (zero alphaTest discard) */
    var floraMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.66,
      metalness: 0.02,
      side: THREE.DoubleSide
    });

    floraMat.onBeforeCompile = function (sh) {
      sh.uniforms.uT = grassUniforms.uT;
      sh.uniforms.uReduce = grassUniforms.uReduce;
      sh.uniforms.uPlayerPos = grassUniforms.uPlayerPos;

      sh.vertexShader = [
        'attribute float aSeed;',
        'attribute vec3 aTint;',
        'attribute float aMode;',
        'uniform float uT, uReduce;',
        'uniform vec3 uPlayerPos;',
        'varying float vBladeH;',
        'varying vec3 vGrassTint;',
        'varying vec2 vFUV;',
        'varying float vFloraMode;'
      ].join('\n') + '\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        [
          '#include <begin_vertex>',
          'vBladeH = uv.y;',
          'vGrassTint = aTint;',
          'vFUV = uv;',
          'vFloraMode = aMode;',
          'vec4 gIP = vec4(0.0, 0.0, 0.0, 1.0);',
          '#ifdef USE_INSTANCING',
          'gIP = instanceMatrix * gIP;',
          '#endif',
          'vec3 gWB = (modelMatrix * gIP).xyz;',
          'float gH2 = uv.y * uv.y;',
          'float isFern = step(0.5, aMode) * (1.0 - step(1.5, aMode));',
          'float isReed = step(1.5, aMode) * (1.0 - step(2.5, aMode));',
          'float isLily = step(2.5, aMode) * (1.0 - step(3.5, aMode));',
          'float isStar = step(3.5, aMode);',
          'float swayAmp = mix(mix(mix(mix(0.155, 0.080, isFern), 0.255, isReed), 0.105, isLily), 0.032, isStar);',
          'float pushAmp = mix(mix(mix(mix(0.46, 0.34, isFern), 0.62, isReed), 0.38, isLily), 0.18, isStar);',
          'float gGust = 0.80 + 0.35 * sin(dot(gWB.xz, vec2(0.11, -0.14)) - uT * 0.72);',
          'float gWave = (sin(dot(gWB.xz, vec2(0.36, 0.44)) - uT * 2.05 + aSeed * 3.14159) + 0.42 * cos(uT * 2.9 + gWB.z * 0.58 - gWB.x * 0.30 + aSeed * 6.2831)) * gGust;',
          'float gWA = (1.0 - uReduce) * swayAmp * gH2;',
          'transformed.x += gWave * gWA;',
          'transformed.z += (gWave * 0.55 + 0.20) * gWA;',
          'vec2 gTG = gWB.xz - uPlayerPos.xz;',
          'float gPD = length(gTG);',
          'float gPush = (1.0 - smoothstep(0.18, 1.65, gPD)) * (1.0 - smoothstep(0.0, 2.4, abs(gWB.y - uPlayerPos.y)));',
          'vec2 gPDir = gPD > 0.001 ? (gTG / gPD) : vec2(1.0, 0.0);',
          'transformed.xz += gPDir * gPush * pushAmp * gH2;',
          'transformed.y -= gPush * 0.16 * gH2;'
        ].join('\n')
      );

      sh.fragmentShader = [
        'varying float vBladeH;',
        'varying vec3 vGrassTint;',
        'varying vec2 vFUV;',
        'varying float vFloraMode;'
      ].join('\n') + '\n' + sh.fragmentShader
        .replace(
          '#include <color_fragment>',
          [
            '#include <color_fragment>',
            'float fFern = step(0.5, vFloraMode) * (1.0 - step(1.5, vFloraMode));',
            'float fReed = step(1.5, vFloraMode) * (1.0 - step(2.5, vFloraMode));',
            'float fLily = step(2.5, vFloraMode) * (1.0 - step(3.5, vFloraMode));',
            'float fStar = step(3.5, vFloraMode);',
            'float fGrass = 1.0 - clamp(fFern + fReed + fLily + fStar, 0.0, 1.0);',
            'float gRootAO = mix(0.20, 1.0, smoothstep(0.0, 0.54, vBladeH));',
            'float gRidge = 1.0 - abs(vFUV.x - 0.5) * 0.32;',
            'vec3 cGrass = mix(vGrassTint * 0.30 + vec3(0.006, 0.018, 0.014), vGrassTint * 1.08 + vec3(0.012, 0.042, 0.028), smoothstep(0.22, 1.0, vBladeH)) * gRootAO * gRidge;',
            'float fRib = smoothstep(0.0, 0.45, abs(vFUV.x - 0.5));',
            'vec3 cFern = mix(vGrassTint * 0.42, vGrassTint * 1.40, smoothstep(0.15, 0.95, vBladeH)) * (0.72 + 0.34 * fRib) * mix(0.22, 1.0, smoothstep(0.0, 0.42, vBladeH));',
            'float rFeather = 0.78 + 0.32 * smoothstep(0.15, 0.50, 0.5 - abs(vFUV.x - 0.5));',
            'vec3 cReed = mix(vec3(0.042, 0.105, 0.072) * mix(0.28, 1.0, vBladeH), mix(vGrassTint * 0.72, vec3(0.56, 0.49, 0.37), 0.55) * rFeather, smoothstep(0.58, 0.76, vBladeH));',
            'vec3 cLily = mix(vec3(0.025, 0.095, 0.055) * mix(0.35, 1.1, vBladeH), mix(vGrassTint * 0.95, vGrassTint * 1.55, smoothstep(0.58, 1.0, vBladeH)), smoothstep(0.48, 0.60, vBladeH));',
            'vec3 cStar = mix(vec3(0.024, 0.088, 0.052) * mix(0.45, 1.05, vBladeH), vGrassTint, smoothstep(0.52, 0.68, vBladeH));',
            'diffuseColor.rgb = cGrass * fGrass + cFern * fFern + cReed * fReed + cLily * fLily + cStar * fStar;'
          ].join('\n')
        )
        .replace(
          '#include <emissivemap_fragment>',
          [
            '#include <emissivemap_fragment>',
            'float fmFern = step(0.5, vFloraMode) * (1.0 - step(1.5, vFloraMode));',
            'float fmReed = step(1.5, vFloraMode) * (1.0 - step(2.5, vFloraMode));',
            'float fmLily = step(2.5, vFloraMode) * (1.0 - step(3.5, vFloraMode));',
            'float fmStar = step(3.5, vFloraMode);',
            'float gBRim = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.0);',
            'float gTGlow = smoothstep(mix(0.40, 0.62, fmReed), 1.0, vBladeH);',
            'vec3 emBase = vGrassTint * (0.10 * gTGlow + 0.22 * gBRim * gTGlow) * (1.0 - fmLily - fmStar) * (1.0 - fmReed * 0.45);',
            'vec3 emLily = vec3(0.95, 0.12, 0.16) * smoothstep(0.50, 0.72, vBladeH) * (0.46 + 0.50 * gBRim) * fmLily;',
            'vec3 emStar = vGrassTint * smoothstep(0.56, 0.80, vBladeH) * (0.10 + 0.18 * gBRim) * fmStar;',
            'totalEmissiveRadiance += emBase + emLily + emStar;'
          ].join('\n')
        );
    };

    function createFloraInst(geo, mats, seeds, tints, count) {
      geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds.subarray(0, count), 1));
      geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tints.subarray(0, count * 3), 3));
      var inst = new THREE.InstancedMesh(geo, floraMat, count);
      for (var i = 0; i < count; i++) inst.setMatrixAt(i, mats[i]);
      inst.instanceMatrix.needsUpdate = true;
      inst.receiveShadow = true;
      inst.castShadow = false;
      inst.frustumCulled = false;
      parent.add(inst);
      return inst;
    }

    /* 1) 9-blade curved anime meadow grass tufts (2400 low / 5000 high) */
    var tuftGeo = makeGrassTuftGeo(THREE);
    var count = c.isLow ? 2400 : 5000;
    var mats = [], seeds = new Float32Array(count), tints = new Float32Array(count * 3);
    var placed = 0, tries = 0;
    while (placed < count && tries < count * 8) {
      tries++;
      var onStairEdge = (tries % 11 === 0);
      var gx, gz, gy;
      if (onStairEdge) {
        gz = -30.5 + rnd() * 19.1;
        if (gz < -30.5) continue;
        var stHalfW = stairHalfWidth(gz);
        gx = (rnd() > 0.5 ? 1 : -1) * (stHalfW + 0.98 + rnd() * 1.35);
        gy = U.envTerrainY(gx, gz);
      } else {
        gz = -14.2 + rnd() * 30.4;
        gx = (rnd() > 0.5 ? 1 : -1) * (2.54 + Math.pow(rnd(), 0.72) * 18.2);
        gy = U.envTerrainY(gx, gz);
        if (clearObstacles(gx, gz)) continue;
        /* Leave raked Zen gravel core open except along border moss clumps */
        var inZenBand = Math.abs(gx) > 2.95 && Math.abs(gx) < 5.35 && gz > -9.6 && gz < 12.2;
        if (inZenBand && U.fbm(n, gx * 0.42, gz * 0.42, 2) < 0.62) continue;
        if (U.fbm(n, gx * 0.35, gz * 0.35, 2) < 0.20 && Math.abs(gx) < 8.5) continue;
      }
      if (nearHeroTrunk(gx, gz, 0.78) || nearCairn(gx, gz, 0.65)) continue;
      var nearTree = nearHeroCanopy(gx, gz);
      p.set(gx, gy, gz);
      e.set((rnd() - 0.5) * 0.14, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.14);
      q.setFromEuler(e);
      var hScale = onStairEdge ? (0.48 + rnd() * 0.38) : (0.62 + rnd() * 0.80);
      var wScale = 0.85 + rnd() * 0.52;
      sc.set(wScale, hScale, wScale);
      m4.compose(p, q, sc); mats.push(m4.clone());
      seeds[placed] = rnd();
      if (nearTree && rnd() > 0.58) col.setHSL(0.95 - rnd() * 0.08, 0.56, 0.22 + rnd() * 0.10);
      else col.setHSL(0.40 + (rnd() - 0.5) * 0.06, 0.52 + rnd() * 0.18, (Math.abs(gx) > 13.0 ? 0.15 : 0.20) + rnd() * 0.12);
      tints[placed * 3] = col.r; tints[placed * 3 + 1] = col.g; tints[placed * 3 + 2] = col.b;
      placed++;
    }
    var grassInst = createFloraInst(tuftGeo, mats, seeds, tints, placed);

    /* 2) Finely serrated 8-frond woodland sword ferns around roots & boulders */
    var fernN = c.isLow ? 120 : 240, fernGeo = makeFernGeo(THREE);
    var fMats = [], fSeeds = new Float32Array(fernN), fTints = new Float32Array(fernN * 3), fCount = 0;
    for (var fni = 0; fni < fernN; fni++) {
      var fx, fz;
      if (fni < fernN * 0.52) {
        var anchor = HERO_TREES[fni % HERO_TREES.length];
        var fa = rnd() * Math.PI * 2, fr = 1.05 + rnd() * 2.5;
        fx = anchor[0] + Math.cos(fa) * fr; fz = anchor[1] + Math.sin(fa) * fr;
      } else if (fni < fernN * 0.70) {
        var ca = CAIRN_SPOTS[fni % CAIRN_SPOTS.length];
        var caAng = rnd() * Math.PI * 2, caRad = 0.72 + rnd() * 0.95;
        fx = ca.x + Math.cos(caAng) * caRad; fz = ca.z + Math.sin(caAng) * caRad;
      } else {
        fx = (rnd() > 0.5 ? 1 : -1) * (5.4 + rnd() * 12.2); fz = -13.0 + rnd() * 28.0;
      }
      if (clearObstacles(fx, fz) || Math.abs(fx) < 2.68 || nearHeroTrunk(fx, fz, 0.85)) continue;
      p.set(fx, U.envTerrainY(fx, fz), fz);
      e.set((rnd() - 0.5) * 0.16, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.16);
      q.setFromEuler(e); var fs = 0.85 + rnd() * 0.78; sc.set(fs, fs * (0.85 + rnd() * 0.35), fs);
      m4.compose(p, q, sc); fMats.push(m4.clone());
      fSeeds[fCount] = rnd();
      col.setHSL(0.38 + (rnd() - 0.5) * 0.05, 0.55, 0.20 + rnd() * 0.10);
      fTints[fCount * 3] = col.r; fTints[fCount * 3 + 1] = col.g; fTints[fCount * 3 + 2] = col.b;
      fCount++;
    }
    var fernInst = createFloraInst(fernGeo, fMats, fSeeds, fTints, fCount);

    /* 3) Wispy 5-stalk golden-taupe Susuki pampas plumes */
    var reedN = c.isLow ? 115 : 230, reedGeo = makeReedGeo(THREE);
    var rMats = [], rSeeds = new Float32Array(reedN), rTints = new Float32Array(reedN * 3), rCount = 0;
    for (var rni = 0; rni < reedN; rni++) {
      var rx2 = (rnd() > 0.5 ? 1 : -1) * (5.6 + Math.pow(rnd(), 0.74) * 11.4), rz2 = -13.5 + rnd() * 28.8;
      if (clearObstacles(rx2, rz2) || nearHeroTrunk(rx2, rz2, 1.0)) continue;
      p.set(rx2, U.envTerrainY(rx2, rz2), rz2);
      e.set((rnd() - 0.5) * 0.12, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.12);
      q.setFromEuler(e); var rs = 0.82 + rnd() * 0.54; sc.set(rs, rs * (0.9 + rnd() * 0.35), rs);
      m4.compose(p, q, sc); rMats.push(m4.clone());
      rSeeds[rCount] = rnd();
      col.setHSL(0.10 + (rnd() - 0.5) * 0.04, 0.30, 0.34 + rnd() * 0.14);
      rTints[rCount * 3] = col.r; rTints[rCount * 3 + 1] = col.g; rTints[rCount * 3 + 2] = col.b;
      rCount++;
    }
    var reedInst = createFloraInst(reedGeo, rMats, rSeeds, rTints, rCount);

    /* 4) Deep crimson Higanbana spider-lilies — three stems per clump, as they
       actually grow: a single bloom reads as a wire at game distance */
    var lilyAnchors = c.isLow ? 42 : 88, lilyGeo = makeSpiderLilyGeo(THREE);
    var lMats = [], lSeeds = new Float32Array(lilyAnchors * 3), lTints = new Float32Array(lilyAnchors * 9), lCount = 0;
    for (var lni = 0; lni < lilyAnchors; lni++) {
      var lx2, lz2;
      if (lni < lilyAnchors * 0.55) {
        lx2 = (lni % 2 === 0 ? -1 : 1) * (2.68 + rnd() * 1.95); lz2 = -9.8 + rnd() * 22.0;
      } else {
        var tb2 = HERO_TREES[lni % HERO_TREES.length];
        var la = rnd() * Math.PI * 2, lr = 1.15 + rnd() * 2.1;
        lx2 = tb2[0] + Math.cos(la) * lr; lz2 = tb2[1] + Math.sin(la) * lr;
      }
      if (clearObstacles(lx2, lz2) || nearHeroTrunk(lx2, lz2, 0.85)) continue;
      var baseY = U.envTerrainY(lx2, lz2);
      for (var lc = 0; lc < 3; lc++) {
        var cAng = rnd() * Math.PI * 2, cRad = lc === 0 ? 0 : 0.055 + rnd() * 0.075;
        p.set(lx2 + Math.cos(cAng) * cRad, baseY, lz2 + Math.sin(cAng) * cRad);
        e.set((rnd() - 0.5) * 0.14, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.14);
        q.setFromEuler(e); var ls = 0.78 + rnd() * 0.44; sc.set(ls, ls * (0.86 + rnd() * 0.34), ls);
        m4.compose(p, q, sc); lMats.push(m4.clone());
        lSeeds[lCount] = rnd();
        col.setHex(rnd() < 0.62 ? 0xd91628 : (rnd() < 0.5 ? 0xb80e22 : 0xff2b3d));
        lTints[lCount * 3] = col.r; lTints[lCount * 3 + 1] = col.g; lTints[lCount * 3 + 2] = col.b;
        lCount++;
      }
    }
    var lilyInst = createFloraInst(lilyGeo, lMats, lSeeds, lTints, lCount);

    /* 5) Tiny twilight white & lavender star-moss blooms near stones & curbs */
    var starN = c.isLow ? 105 : 210, starGeo = makeStarMossGeo(THREE);
    var sMats = [], sSeeds = new Float32Array(starN), sTints = new Float32Array(starN * 3), sCount = 0;
    var starCols = [0xcfd2ee, 0xb4a8dd, 0xc8cbe8, 0x9f8fd0, 0xd8d8ef];
    for (var sni = 0; sni < starN; sni++) {
      var sx2, sz2;
      if (sni < starN * 0.58) {
        /* nestled right beside path curbs & stepping slab edges */
        sx2 = (sni % 2 === 0 ? -1 : 1) * (2.05 + rnd() * 0.72);
        sz2 = -10.0 + rnd() * 23.2;
      } else {
        /* nestled around cairns & Zen boulders */
        var cs2 = CAIRN_SPOTS[sni % CAIRN_SPOTS.length];
        var sa2 = rnd() * Math.PI * 2, sr2 = 0.62 + rnd() * 1.15;
        sx2 = cs2.x + Math.cos(sa2) * sr2;
        sz2 = cs2.z + Math.sin(sa2) * sr2;
      }
      if (clearObstacles(sx2, sz2)) continue;
      p.set(sx2, U.envTerrainY(sx2, sz2) + (Math.abs(sx2) < 2.25 ? 0.015 : 0.0), sz2);
      e.set((rnd() - 0.5) * 0.16, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.16);
      q.setFromEuler(e); var ss2 = 0.60 + rnd() * 0.52; sc.set(ss2, ss2 * (0.85 + rnd() * 0.35), ss2);
      m4.compose(p, q, sc); sMats.push(m4.clone());
      sSeeds[sCount] = rnd();
      col.setHex(starCols[sCount % starCols.length]);
      sTints[sCount * 3] = col.r; sTints[sCount * 3 + 1] = col.g; sTints[sCount * 3 + 2] = col.b;
      sCount++;
    }
    var starInst = createFloraInst(starGeo, sMats, sSeeds, sTints, sCount);

    /* Emerald meadow fireflies (Points) */
    var ffN = c.isLow ? 58 : 120;
    var ffPos = new Float32Array(ffN * 3), ffCol = new Float32Array(ffN * 3), ffBase = [];
    for (var fi = 0; fi < ffN; fi++) {
      var fx2 = (rnd() > 0.5 ? 1 : -1) * (2.7 + rnd() * 11.2), fz2 = -11.5 + rnd() * 25.5;
      var fy2 = U.envTerrainY(fx2, fz2) + 0.28 + rnd() * 1.55;
      ffPos[fi * 3] = fx2; ffPos[fi * 3 + 1] = fy2; ffPos[fi * 3 + 2] = fz2;
      col.setHex(fi % 3 === 0 ? 0x86f5ac : (fi % 3 === 1 ? 0xaeffc4 : 0xcbf79e));
      ffCol[fi * 3] = col.r; ffCol[fi * 3 + 1] = col.g; ffCol[fi * 3 + 2] = col.b;
      ffBase.push({ x: fx2, y: fy2, z: fz2, ph: rnd() * Math.PI * 2, sp: 0.45 + rnd() * 0.65 });
    }
    var ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    ffGeo.setAttribute('color', new THREE.BufferAttribute(ffCol, 3));
    var ffMat = new THREE.PointsMaterial({
      size: 0.15,
      map: makeOrbTex(THREE, 'rgba(250,255,252,1)', 'rgba(135,248,180,0.68)', 'rgba(60,210,130,0)'),
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var ffPts = new THREE.Points(ffGeo, ffMat);
    ffPts.frustumCulled = false; ffPts.renderOrder = 6;
    parent.add(ffPts);
    var fireflyState = { pts: ffPts, base: ffBase, mat: ffMat };
    c.G.fireflies = fireflyState;
    _state.fireflies = fireflyState;

    /* Subtle drifting mist motes (Points) */
    var mistN = c.isLow ? 68 : 136;
    var mistPos = new Float32Array(mistN * 3), mistBase = [];
    for (var mi = 0; mi < mistN; mi++) {
      var mx = (rnd() - 0.5) * 32.0, mz = -22.0 + rnd() * 38.0;
      var my = U.envTerrainY(mx, mz) + 0.18 + rnd() * 1.35;
      mistPos[mi * 3] = mx; mistPos[mi * 3 + 1] = my; mistPos[mi * 3 + 2] = mz;
      mistBase.push({ x: mx, y: my, z: mz, vx: 0.14 + rnd() * 0.18, vz: 0.08 + rnd() * 0.12, ph: rnd() * Math.PI * 2 });
    }
    var mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
    var mistMat = new THREE.PointsMaterial({
      size: 0.62,
      map: makeOrbTex(THREE, 'rgba(215,238,248,0.34)', 'rgba(150,200,220,0.12)', 'rgba(110,168,195,0)'),
      color: 0x8cc2d4,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var mistPts = new THREE.Points(mistGeo, mistMat);
    mistPts.frustumCulled = false; mistPts.renderOrder = 5;
    parent.add(mistPts);
    var mistState = { pts: mistPts, base: mistBase, mat: mistMat };
    c.G.mistMotes = mistState;
    _state.mist = mistState;

    return {
      floraMat: floraMat,
      grassInst: grassInst,
      fernInst: fernInst,
      reedInst: reedInst,
      lilyInst: lilyInst,
      starInst: starInst,
      fireflies: fireflyState,
      mist: mistState,
      uniforms: grassUniforms
    };
  }

  function updateFlora(t, simDt, rx, rz, REDUCE) {
    var red = !!REDUCE;
    var uRed = red ? 1.0 : 0.0;

    if (_state.grassUniforms) {
      _state.grassUniforms.uReduce.value = uRed;
      _state.grassUniforms.uPlayerPos.value.set(rx || 0, U.groundY(rz || 0), rz || 0);
      if (_state.ownsGrassUT) _state.grassUniforms.uT.value = t;
    }
    if (_state.groundUniforms) {
      _state.groundUniforms.uReduce.value = uRed;
      if (_state.ownsGroundUT) _state.groundUniforms.uT.value = t;
    }

    if (!red) {
      if (_state.fireflies) {
        var ffA = _state.fireflies.pts.geometry.attributes.position.array;
        var ffB = _state.fireflies.base;
        for (var fi = 0; fi < ffB.length; fi++) {
          var fb = ffB[fi];
          ffA[fi * 3] = fb.x + Math.sin(t * fb.sp + fb.ph) * 0.44;
          ffA[fi * 3 + 1] = fb.y + Math.sin(t * fb.sp * 1.3 + fb.ph) * 0.24;
          ffA[fi * 3 + 2] = fb.z + Math.cos(t * fb.sp * 0.9 + fb.ph) * 0.44;
        }
        _state.fireflies.pts.geometry.attributes.position.needsUpdate = true;
      }

      if (_state.mist) {
        var mA = _state.mist.pts.geometry.attributes.position.array;
        var mB = _state.mist.base;
        var dt = simDt || 0;
        for (var mi = 0; mi < mB.length; mi++) {
          var mb = mB[mi];
          mb.x += mb.vx * dt;
          mb.z += mb.vz * dt;
          if (mb.x > 17.5) mb.x = -17.5;
          if (mb.z > 16.5) mb.z = -22.5;
          mA[mi * 3] = mb.x;
          mA[mi * 3 + 1] = mb.y + Math.sin(t * 0.55 + mb.ph) * 0.12;
          mA[mi * 3 + 2] = mb.z;
        }
        _state.mist.pts.geometry.attributes.position.needsUpdate = true;
      }
    }
  }

  W.buildGround = buildGround;
  W.buildGrass = buildGrass;
  W.updateFlora = updateFlora;
})(typeof window !== 'undefined' ? window : globalThis);
