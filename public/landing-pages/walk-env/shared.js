(function (root) {
  'use strict';

  var W = root.WalkEnv = root.WalkEnv || {};

  var STAIR = {
    PODIUM: 7.0,
    STEPS: 40,
    Z0: -11.0,
    RUN: 0.55,
    W: 8.4
  };

  function rnd(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function noise(seed) {
    var r = rnd(seed), S = 128, p = new Float32Array(S * S);
    for (var i = 0; i < S * S; i++) p[i] = r();
    return function (x, y) {
      var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      var x0 = ((ix % S) + S) % S, y0 = ((iy % S) + S) % S;
      var x1 = (x0 + 1) % S, y1 = (y0 + 1) % S;
      var a = p[y0 * S + x0], b = p[y0 * S + x1];
      var c = p[y1 * S + x0], d = p[y1 * S + x1];
      return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
    };
  }

  function fbm(n, x, y, oct, lac, gain) {
    var sum = 0, amp = 0.5, f = 1, norm = 0;
    var count = oct || 4, l = lac || 2.05, g = gain || 0.5;
    for (var i = 0; i < count; i++) {
      sum += n(x * f, y * f) * amp;
      norm += amp;
      f *= l;
      amp *= g;
    }
    return sum / (norm || 1);
  }

  function cvs(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d', { willReadFrequently: true });
    return c;
  }

  function ctx(c) {
    return c.getContext('2d', { willReadFrequently: true });
  }

  function tex(THREE, c, rep, srgb, renderer) {
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    if (rep) t.repeat.set(rep[0], rep[1]);
    var r = renderer || (root.__kage && root.__kage.renderer);
    var maxA = (r && r.capabilities && r.capabilities.getMaxAnisotropy) ? r.capabilities.getMaxAnisotropy() : 4;
    t.anisotropy = Math.min(8, maxA || 4);
    if (srgb !== false && THREE.sRGBEncoding !== undefined) t.encoding = THREE.sRGBEncoding;
    t.needsUpdate = true;
    return t;
  }

  function normFromHeight(hCvs, strength) {
    var w = hCvs.width, h = hCvs.height;
    var src = ctx(hCvs).getImageData(0, 0, w, h).data;
    var out = cvs(w, h), ox = ctx(out), img = ox.createImageData(w, h), d = img.data;
    var s = strength || 2.0;
    function smp(x, y) {
      return src[((((y % h) + h) % h) * w + (((x % w) + w) % w)) * 4] / 255;
    }
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var dx = (smp(x + 1, y) - smp(x - 1, y)) * s;
        var dy = (smp(x, y + 1) - smp(x, y - 1)) * s;
        var nx = -dx, ny = -dy, nz = 1, il = 1 / Math.hypot(nx, ny, nz);
        var p = (y * w + x) * 4;
        d[p] = ((nx * il * 0.5 + 0.5) * 255) | 0;
        d[p + 1] = ((ny * il * 0.5 + 0.5) * 255) | 0;
        d[p + 2] = ((nz * il * 0.5 + 0.5) * 255) | 0;
        d[p + 3] = 255;
      }
    }
    ox.putImageData(img, 0, 0);
    return out;
  }

  function merge(THREE, list) {
    if (!list || !list.length) return new THREE.BufferGeometry();
    var vN = 0, iN = 0, hasNorm = true, hasUv = true, hasCol = true;
    for (var i = 0; i < list.length; i++) {
      var g = list[i];
      var pc = g.attributes.position.count;
      vN += pc;
      iN += g.index ? g.index.count : pc;
      if (!g.attributes.normal) hasNorm = false;
      if (!g.attributes.uv) hasUv = false;
      if (!g.attributes.color) hasCol = false;
    }
    var pos = new Float32Array(vN * 3);
    var nor = hasNorm ? new Float32Array(vN * 3) : null;
    var uv = hasUv ? new Float32Array(vN * 2) : null;
    var col = hasCol ? new Float32Array(vN * 3) : null;
    var idx = vN > 65535 ? new Uint32Array(iN) : new Uint16Array(iN);
    var vo = 0, io = 0;
    for (var j = 0; j < list.length; j++) {
      var g2 = list[j];
      var pCount = g2.attributes.position.count;
      pos.set(g2.attributes.position.array, vo * 3);
      if (nor) nor.set(g2.attributes.normal.array, vo * 3);
      if (uv) uv.set(g2.attributes.uv.array, vo * 2);
      if (col) col.set(g2.attributes.color.array, vo * 3);
      if (g2.index) {
        var gi = g2.index.array;
        for (var k = 0; k < gi.length; k++) idx[io + k] = gi[k] + vo;
        io += gi.length;
      } else {
        for (var k2 = 0; k2 < pCount; k2++) idx[io + k2] = k2 + vo;
        io += pCount;
      }
      vo += pCount;
      g2.dispose();
    }
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (nor) out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    return out;
  }

  function glowTex(THREE) {
    var S = 128, c = cvs(S, S);
    var x = ctx(c), g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,220,170,.85)');
    g.addColorStop(0.55, 'rgba(255,150,70,.28)');
    g.addColorStop(1, 'rgba(255,120,50,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
    return new THREE.CanvasTexture(c);
  }

  function slabGeo(THREE) {
    var g = new THREE.BoxGeometry(1, 0.075, 1, 2, 1, 2);
    var p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      var edge = Math.abs(x) > 0.25 || Math.abs(z) > 0.25;
      var chip = Math.sin(x * 11.3 + z * 17.7) * 0.026;
      if (y > 0) {
        x *= 0.89 + chip * 0.4;
        z *= 0.88 - chip * 0.4;
        if (!edge) y += 0.008;
      } else if (edge) {
        x += chip * 0.35;
        z -= chip * 0.35;
      }
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
  }

  function groundY(z) {
    if (z > STAIR.Z0) return 0;
    var t = Math.min(1, (STAIR.Z0 - z) / (STAIR.STEPS * STAIR.RUN));
    return STAIR.PODIUM * Math.floor(t * STAIR.STEPS + 0.5) / STAIR.STEPS;
  }

  function envTerrainY(x, z) {
    if (z < -10.8 && Math.abs(x) < 6.4) return groundY(z);
    var ax = Math.abs(x);
    if (z < -31.0 && ax < 22.0) return 0;
    var sideStair = 0;
    if (z < -10.8 && z > -32.0 && ax >= 6.4) {
      var sks = Math.max(0, Math.min(1, (ax - 6.4) / 2.8));
      sideStair = groundY(z) * sks * sks * (3 - 2 * sks);
    }
    var ex = Math.max(0, ax - 7.6);
    var ez = z > 14.8 ? (z - 14.8) : 0;
    var r = Math.hypot(ex, ez);
    var berm = 0;
    if (r > 0.01) {
      var k = Math.min(1, r / 9.0), sk = k * k * (3 - 2 * k);
      var undul = (Math.sin(x * 0.25 + 0.8) * Math.cos(z * 0.22) * 0.5 + 0.5) * 0.46 * sk;
      berm = sk * (0.48 + r * 0.12) + undul;
    }
    return Math.min(4.6, Math.max(sideStair, berm + sideStair * 0.62));
  }

  function clearEmber(gx, gz) {
    return Math.hypot(gx + 5.2, gz - 1.0) < 1.35 ||
      Math.hypot(gx - 5.2, gz + 2.0) < 1.35 ||
      Math.hypot(gx + 6.0, gz + 6.0) < 1.35;
  }

  function update(t, simDt, rx, rz, REDUCE) {
    if (typeof W.updateFlora === 'function') W.updateFlora(t, simDt, rx, rz, REDUCE);
    if (typeof W.updateTrees === 'function') W.updateTrees(t, simDt, REDUCE);
    if (typeof W.updateStairsLights === 'function') W.updateStairsLights(t, simDt, REDUCE);
  }

  W.update = update;

  W.utils = {
    rnd: rnd,
    noise: noise,
    fbm: fbm,
    cvs: cvs,
    ctx: ctx,
    tex: tex,
    normFromHeight: normFromHeight,
    merge: merge,
    glowTex: glowTex,
    slabGeo: slabGeo,
    groundY: groundY,
    envTerrainY: envTerrainY,
    clearEmber: clearEmber,
    STAIR: STAIR
  };
})(typeof window !== 'undefined' ? window : globalThis);
