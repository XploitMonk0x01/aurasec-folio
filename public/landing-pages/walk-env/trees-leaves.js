(function (root) {
  'use strict';

  var W = root.WalkEnv = root.WalkEnv || {};

  var _state = {
    uniforms: {
      uT: { value: 0 },
      uReduce: { value: 0 }
    },
    petalInst: null,
    petalList: null,
    scratch: null
  };

  function bleedTransparentRGB(canvas) {
    var w = canvas.width, h = canvas.height;
    var cx = W.utils.ctx(canvas);
    var img = cx.getImageData(0, 0, w, h);
    var d = img.data;
    var copy = new Uint8ClampedArray(d);
    for (var y = 1; y < h - 1; y++) {
      for (var x = 1; x < w - 1; x++) {
        var idx = (y * w + x) * 4;
        if (copy[idx + 3] >= 24) continue;
        var rSum = 0, gSum = 0, bSum = 0, cnt = 0;
        for (var oy = -1; oy <= 1; oy++) {
          for (var ox = -1; ox <= 1; ox++) {
            if (ox === 0 && oy === 0) continue;
            var nIdx = ((y + oy) * w + (x + ox)) * 4;
            if (copy[nIdx + 3] >= 80) {
              rSum += copy[nIdx];
              gSum += copy[nIdx + 1];
              bSum += copy[nIdx + 2];
              cnt++;
            }
          }
        }
        if (cnt > 0) {
          d[idx] = (rSum / cnt) | 0;
          d[idx + 1] = (gSum / cnt) | 0;
          d[idx + 2] = (bSum / cnt) | 0;
        }
      }
    }
    cx.putImageData(img, 0, 0);
    return canvas;
  }

  function texBark(U) {
    var TW = 256, TH = 512;
    var rnd = U.rnd(419), n = U.noise(419), nLichen = U.noise(823);
    var c = U.cvs(TW, TH), x = U.ctx(c);
    var h = U.cvs(TW, TH), hx = U.ctx(h);
    var r = U.cvs(TW, TH), rx = U.ctx(r);

    x.fillStyle = '#251a1b';
    x.fillRect(0, 0, TW, TH);
    hx.fillStyle = '#787878';
    hx.fillRect(0, 0, TW, TH);
    rx.fillStyle = '#e0e0e0';
    rx.fillRect(0, 0, TW, TH);

    /* Deeply furrowed vertical-twisting cherry/maple bark plates & crevices (periodic in X and Y) */
    var TAU = Math.PI * 2;
    for (var i = 0; i < 150; i++) {
      var bx = rnd() * TW;
      var bw = 1.4 + rnd() * 5.0;
      var ridge = rnd() > 0.42;
      var cycles = 1 + ((i % 3) | 0);
      var ph = rnd() * TAU;
      var amp = 5 + rnd() * 8;
      var strokeAl = ridge ? (0.36 + rnd() * 0.24) : (0.72 + rnd() * 0.20);
      var colStr = ridge
        ? ('rgba(' + ((94 + rnd() * 34) | 0) + ',' + ((76 + rnd() * 26) | 0) + ',' + ((74 + rnd() * 26) | 0) + ',' + strokeAl.toFixed(2) + ')')
        : ('rgba(9,6,8,' + strokeAl.toFixed(2) + ')');
      var hVal = ridge ? ((192 + rnd() * 48) | 0) : ((22 + rnd() * 24) | 0);
      var rVal = ridge ? ((168 + rnd() * 32) | 0) : ((238 + rnd() * 14) | 0);

      for (var wrap = -1; wrap <= 1; wrap++) {
        var sx = bx + wrap * TW;
        x.strokeStyle = colStr;
        x.lineWidth = bw;
        hx.strokeStyle = 'rgb(' + hVal + ',' + hVal + ',' + hVal + ')';
        hx.lineWidth = bw;
        rx.strokeStyle = 'rgb(' + rVal + ',' + rVal + ',' + rVal + ')';
        rx.lineWidth = bw * 0.9;

        x.beginPath(); hx.beginPath(); rx.beginPath();
        for (var y = 0; y <= TH; y += 16) {
          var v = y / TH;
          var ox = Math.sin(v * TAU * cycles + ph) * amp + Math.sin(v * TAU * 2 + i) * 3.5;
          if (y === 0) { x.moveTo(sx + ox, y); hx.moveTo(sx + ox, y); rx.moveTo(sx + ox, y); }
          else { x.lineTo(sx + ox, y); hx.lineTo(sx + ox, y); rx.lineTo(sx + ox, y); }
        }
        x.stroke(); hx.stroke(); rx.stroke();
      }
    }

    /* Horizontal cherry/maple lenticels + organic crusty silver-lichen colonies */
    for (var j = 0; j < 130; j++) {
      var lx = rnd() * TW, ly = rnd() * TH, lw = 8 + rnd() * 20;
      var isLichen = (j % 4 === 0);
      for (var wrapL = -1; wrapL <= 1; wrapL++) {
        var wx = lx + wrapL * TW;
        if (isLichen) {
          var subCount = 6 + (j % 5);
          for (var si = 0; si < subCount; si++) {
            var sx2 = wx + (rnd() - 0.5) * 18;
            var sy2 = ly + (rnd() - 0.5) * 10;
            var sr2 = 1.4 + rnd() * 3.2;
            x.fillStyle = 'rgba(148,166,158,' + (0.22 + rnd() * 0.24).toFixed(2) + ')';
            x.beginPath();
            x.arc(sx2, sy2, sr2, 0, TAU);
            x.fill();
            hx.fillStyle = 'rgba(196,196,196,0.55)';
            hx.beginPath();
            hx.arc(sx2, sy2, sr2, 0, TAU);
            hx.fill();
            rx.fillStyle = 'rgba(150,150,150,0.65)';
            rx.beginPath();
            rx.arc(sx2, sy2, sr2, 0, TAU);
            rx.fill();
          }
        } else {
          x.fillStyle = 'rgba(92,70,66,0.42)';
          x.fillRect(wx, ly, lw, 2);
          hx.fillStyle = '#b4b4b4';
          hx.fillRect(wx, ly, lw, 2);
        }
      }
    }

    /* Seamless pixel-level bark micro-furrows, lichen stippling, and crevice roughness */
    var img = x.getImageData(0, 0, TW, TH), d = img.data;
    var himg = hx.getImageData(0, 0, TW, TH), hd = himg.data;
    var rimg = rx.getImageData(0, 0, TW, TH), rd = rimg.data;
    for (var py = 0; py < TH; py++) {
      var ny = (py / TH) * 32;
      for (var px = 0; px < TW; px++) {
        var nx = (px / TW) * 16;
        var idx = (py * TW + px) * 4;
        var grain = U.fbm(n, nx, ny * 0.5, 3, 2.0, 0.5);
        var lich = U.fbm(nLichen, nx * 0.75, ny * 0.75, 4, 2.0, 0.5);
        var micro = (grain - 0.5) * 28;
        var silverMask = (lich > 0.58 && grain > 0.42) ? Math.min(1, (lich - 0.58) * 5.2) : 0;
        var hv = Math.max(0, Math.min(255, hd[idx] + (grain - 0.5) * 48 + silverMask * 26));
        var crv = hv < 90 ? 0.72 : 1.0;

        d[idx] = Math.max(0, Math.min(255, (d[idx] + micro) * crv + silverMask * 72));
        d[idx + 1] = Math.max(0, Math.min(255, (d[idx + 1] + micro) * crv + silverMask * 82));
        d[idx + 2] = Math.max(0, Math.min(255, (d[idx + 2] + micro) * crv + silverMask * 78));
        hd[idx] = hd[idx + 1] = hd[idx + 2] = hv | 0;

        var rv = Math.max(118, Math.min(250, rd[idx] - silverMask * 44 + (90 - Math.min(90, hv)) * 0.45)) | 0;
        rd[idx] = rd[idx + 1] = rd[idx + 2] = rv;
      }
    }
    x.putImageData(img, 0, 0);
    hx.putImageData(himg, 0, 0);
    rx.putImageData(rimg, 0, 0);

    return { map: c, normal: U.normFromHeight(h, 3.0), rough: r };
  }

  function texLeafCluster(U) {
    var S = 512;
    var c = U.cvs(S, S), x = U.ctx(c), rnd = U.rnd(777);
    var TAU = Math.PI * 2;

    function drawMapleLeaf(cx, cy, sc, rot, shade, lobes, drawVeins) {
      x.save();
      x.translate(cx, cy);
      x.rotate(rot);
      x.scale(sc, -sc);

      /* Slender petiole stem */
      x.strokeStyle = 'rgba(' + ((92 * shade) | 0) + ',' + ((48 * shade) | 0) + ',' + ((52 * shade) | 0) + ',0.92)';
      x.lineWidth = 0.042;
      x.lineCap = 'round';
      x.beginPath();
      x.moveTo(0, -0.28);
      x.quadraticCurveTo(0.03, -0.12, 0, 0.02);
      x.stroke();

      var grad = x.createRadialGradient(0, 0.28, 0.04, 0, 0.36, 1.08);
      grad.addColorStop(0, 'rgb(' + Math.round(255 * shade) + ',' + Math.round(236 * shade) + ',' + Math.round(236 * shade) + ')');
      grad.addColorStop(0.58, 'rgb(' + Math.round(232 * shade) + ',' + Math.round(188 * shade) + ',' + Math.round(196 * shade) + ')');
      grad.addColorStop(1, 'rgb(' + Math.round(162 * shade) + ',' + Math.round(118 * shade) + ',' + Math.round(130 * shade) + ')');
      x.fillStyle = grad;

      var spread = lobes === 7 ? 2.66 : 2.30;
      var stepA = spread / (lobes - 1);
      var half = (lobes - 1) * 0.5;
      x.lineJoin = 'round';
      x.beginPath();
      x.moveTo(0, 0.0);
      for (var i = 0; i < lobes; i++) {
        var normIdx = (i - half) / half;
        var a = -spread * 0.5 + spread * (i / (lobes - 1)) + Math.PI * 0.5;
        var len = 1.05 - Math.abs(normIdx) * (lobes === 7 ? 0.50 : 0.42);
        var ca = Math.cos(a), sa = Math.sin(a);
        var px = -sa, py = ca;

        var sinusR = 0.18;
        var sLeftA = a - stepA * 0.48;
        var sRightA = a + stepA * 0.48;
        if (i === 0) x.lineTo(Math.cos(sLeftA) * sinusR, Math.sin(sLeftA) * sinusR + 0.03);

        /* Serrated rising edge along lobe */
        var steps = 4;
        for (var st = 1; st <= steps; st++) {
          var f = st / (steps + 1);
          var rMid = sinusR + (len - sinusR) * f;
          var wEnv = Math.sin(Math.pow(f, 0.72) * Math.PI) * 0.165 * len;
          var maxW = rMid * Math.sin(stepA * 0.42);
          var tooth = Math.min(wEnv * 1.22, maxW);
          var notch = Math.min(wEnv * 0.72, maxW * 0.65);
          x.lineTo(ca * (rMid - 0.025) + px * tooth, sa * (rMid - 0.025) + py * tooth + 0.03);
          x.lineTo(ca * rMid + px * notch, sa * rMid + py * notch + 0.03);
        }

        /* Acuminate lobe tip */
        x.lineTo(ca * len, sa * len + 0.03);

        /* Serrated falling edge along lobe */
        for (var st2 = steps; st2 >= 1; st2--) {
          var f2 = st2 / (steps + 1);
          var rMid2 = sinusR + (len - sinusR) * f2;
          var wEnv2 = Math.sin(Math.pow(f2, 0.72) * Math.PI) * 0.165 * len;
          var maxW2 = rMid2 * Math.sin(stepA * 0.42);
          var tooth2 = Math.min(wEnv2 * 1.22, maxW2);
          var notch2 = Math.min(wEnv2 * 0.72, maxW2 * 0.65);
          x.lineTo(ca * rMid2 - px * notch2, sa * rMid2 - py * notch2 + 0.03);
          x.lineTo(ca * (rMid2 - 0.025) - px * tooth2, sa * (rMid2 - 0.025) - py * tooth2 + 0.03);
        }

        x.lineTo(Math.cos(sRightA) * sinusR, Math.sin(sRightA) * sinusR + 0.03);
      }
      x.lineTo(0, 0.0);
      x.closePath();
      x.fill();

      x.lineWidth = 0.022;
      x.strokeStyle = 'rgba(255,240,242,' + (0.38 * shade).toFixed(2) + ')';
      x.stroke();

      if (drawVeins) {
        x.lineWidth = 0.022;
        x.strokeStyle = 'rgba(255,248,248,' + (0.42 * shade).toFixed(2) + ')';
        for (var vi = 0; vi < lobes; vi++) {
          var normV = (vi - half) / half;
          var va = -spread * 0.5 + spread * (vi / (lobes - 1)) + Math.PI * 0.5;
          var vlen = (1.05 - Math.abs(normV) * (lobes === 7 ? 0.50 : 0.42)) * 0.84;
          var vca = Math.cos(va), vsa = Math.sin(va), vpx = -vsa, vpy = vca;
          x.beginPath();
          x.moveTo(0, 0.03);
          x.lineTo(vca * vlen, vsa * vlen + 0.03);
          x.stroke();
          /* Lateral veinlets */
          if (vlen > 0.58) {
            x.lineWidth = 0.014;
            for (var lv = 1; lv <= 2; lv++) {
              var lr = vlen * (0.34 * lv);
              x.beginPath();
              x.moveTo(vca * lr, vsa * lr + 0.03);
              x.lineTo(vca * (lr + 0.14) + vpx * 0.08, vsa * (lr + 0.14) + vpy * 0.08 + 0.03);
              x.moveTo(vca * lr, vsa * lr + 0.03);
              x.lineTo(vca * (lr + 0.14) - vpx * 0.08, vsa * (lr + 0.14) - vpy * 0.08 + 0.03);
              x.stroke();
            }
            x.lineWidth = 0.022;
          }
        }
      }
      x.restore();
    }

    /* Delicate inner curving organic twig branchlets strictly inside safe radial margin */
    x.lineCap = 'round';
    x.strokeStyle = 'rgba(62,32,36,0.90)';
    for (var si = 0; si < 5; si++) {
      var sa = (si / 5) * TAU + 0.35 + (rnd() - 0.5) * 0.35;
      var sl = S * (0.24 + rnd() * 0.10);
      var sx0 = S * 0.5 + (rnd() - 0.5) * 16, sy0 = S * 0.5 + (rnd() - 0.5) * 16;
      var ex = S * 0.5 + Math.cos(sa) * sl;
      var ey = S * 0.5 + Math.sin(sa) * sl;
      var mx = (sx0 + ex) * 0.5 + Math.cos(sa + 0.85) * sl * 0.18;
      var my = (sy0 + ey) * 0.5 + Math.sin(sa + 0.85) * sl * 0.18;

      x.lineWidth = 3.2;
      x.beginPath();
      x.moveTo(sx0, sy0);
      x.quadraticCurveTo(mx, my, ex, ey);
      x.stroke();

      /* Forked sub-branchlets fanning outward */
      for (var fb = -1; fb <= 1; fb += 2) {
        var fa = sa + fb * (0.45 + rnd() * 0.28);
        var fl = sl * (0.42 + rnd() * 0.16);
        var bx0 = (sx0 + mx) * 0.5, by0 = (sy0 + my) * 0.5;
        x.lineWidth = 1.6;
        x.beginPath();
        x.moveTo(bx0, by0);
        x.quadraticCurveTo(
          bx0 + Math.cos(fa + 0.2) * fl * 0.5,
          by0 + Math.sin(fa + 0.2) * fl * 0.5,
          bx0 + Math.cos(fa) * fl,
          by0 + Math.sin(fa) * fl
        );
        x.stroke();
      }
    }

    /* 52 veined serrated 5/7-lobed Japanese maple leaves strictly kept inside radial margin */
    var LEAF_COUNT = 52;
    var SAFE_BOUND = S * 0.445;
    for (var i = 0; i < LEAF_COUNT; i++) {
      var back = i < 20;
      var ang = (i / (back ? 20 : 32)) * TAU + (rnd() - 0.5) * 0.36;
      var dist = back ? (0.05 + rnd() * 0.23) : (0.09 + rnd() * 0.245);
      var sc = (back ? 25 : 21) + rnd() * 16;
      var maxDistPx = SAFE_BOUND - sc * 1.15;
      var distPx = Math.min(dist * S, Math.max(0, maxDistPx));
      var cx = S * 0.50 + Math.cos(ang) * distPx;
      var cy = S * 0.50 + Math.sin(ang) * distPx * 0.94;
      var shade = back ? (0.45 + rnd() * 0.18) : (0.70 + (1 - cy / S) * 0.30);
      var lobes = (i % 3 === 0) ? 7 : 5;
      drawMapleLeaf(cx, cy, sc, rnd() * TAU, Math.min(1, shade), lobes, !back || (i % 2 === 0));
    }

    return bleedTransparentRGB(c);
  }

  function texSinglePetal(U) {
    var S = 96, c = U.cvs(S, S), x = U.ctx(c);
    /* Crisp miniature 5-lobed falling Japanese maple blossom/leaf */
    x.save();
    x.translate(S * 0.5, S * 0.58);
    x.scale(S * 0.36, -S * 0.36);
    var g = x.createRadialGradient(0, 0.25, 0.05, 0, 0.3, 1.05);
    g.addColorStop(0, '#fff2f4');
    g.addColorStop(0.55, '#ffd0d6');
    g.addColorStop(1, '#ff9aa4');
    x.fillStyle = g;
    x.beginPath();
    var lobes = 5, spread = 2.36;
    for (var i = 0; i < lobes; i++) {
      var a = -spread * 0.5 + spread * (i / (lobes - 1)) + Math.PI * 0.5;
      var len = i === 2 ? 1.08 : (i === 1 || i === 3 ? 0.90 : 0.64);
      var wob = 0.18;
      if (i === 0) x.moveTo(0, 0.02);
      else x.lineTo(0, 0.02);
      x.lineTo(Math.cos(a - wob) * len * 0.48, Math.sin(a - wob) * len * 0.48);
      x.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      x.lineTo(Math.cos(a + wob) * len * 0.48, Math.sin(a + wob) * len * 0.48);
    }
    x.closePath();
    x.fill();
    x.lineWidth = 0.03;
    x.strokeStyle = 'rgba(255,245,247,0.55)';
    x.stroke();
    x.restore();
    return bleedTransparentRGB(c);
  }

  function buildTrees(THREE, parent, ctx) {
    var U = W.utils;
    ctx = ctx || {};
    var G = ctx.G || (ctx.G = {});
    var K = ctx.K || (typeof root !== 'undefined' ? root.__kage : null);
    var isLow = !!(ctx.isLow !== undefined ? ctx.isLow : (ctx.low !== undefined ? ctx.low : (K && K.LOW)));
    var REDUCE = !!(ctx.REDUCE !== undefined ? ctx.REDUCE : (ctx.reduce !== undefined ? ctx.reduce : (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)));
    var renderer = ctx.renderer || (K && K.renderer) || null;
    var TAU = Math.PI * 2;

    if (!_state.scratch) {
      _state.scratch = {
        m: new THREE.Matrix4(),
        q: new THREE.Quaternion(),
        e: new THREE.Euler(),
        s: new THREE.Vector3(),
        p: new THREE.Vector3()
      };
    }
    _state.uniforms.uT.value = (K && K.WORLD && K.WORLD.uT) ? K.WORLD.uT.value : 0;
    _state.uniforms.uReduce.value = REDUCE ? 1.0 : 0.0;

    if (!Array.isArray(G.treeColliders)) G.treeColliders = [];

    /* 8 hero courtyard maples + 12 outer hillside mist-grove trees */
    var trees = [
      { x: -9.8,  y: U.envTerrainY(-9.8, -1.8),   z: -1.8,  sc: 1.24, seed: 101, leanX:  0.26, hero: true },
      { x:  9.6,  y: U.envTerrainY( 9.6, -1.2),   z: -1.2,  sc: 1.20, seed: 202, leanX: -0.26, hero: true },
      { x: -10.5, y: U.envTerrainY(-10.5, -10.8), z: -10.8, sc: 1.14, seed: 303, leanX:  0.20, hero: true },
      { x:  10.4, y: U.envTerrainY( 10.4, -11.2), z: -11.2, sc: 1.12, seed: 404, leanX: -0.20, hero: true },
      { x: -11.4, y: U.envTerrainY(-11.4,  7.6),  z:  7.6,  sc: 1.06, seed: 505, leanX:  0.18, hero: true },
      { x:  11.2, y: U.envTerrainY( 11.2,  6.8),  z:  6.8,  sc: 1.04, seed: 606, leanX: -0.18, hero: true },
      { x: -12.4, y: U.envTerrainY(-12.4, -19.5), z: -19.5, sc: 1.08, seed: 707, leanX:  0.20, hero: true },
      { x:  12.6, y: U.envTerrainY( 12.6, -18.8), z: -18.8, sc: 1.10, seed: 808, leanX: -0.20, hero: true },
      { x: -17.5, y: U.envTerrainY(-17.5, -6.5),  z: -6.5,  sc: 1.38, seed: 901, leanX:  0.14, hero: false },
      { x:  17.8, y: U.envTerrainY( 17.8, -5.8),  z: -5.8,  sc: 1.35, seed: 902, leanX: -0.14, hero: false },
      { x: -18.2, y: U.envTerrainY(-18.2,  4.2),  z:  4.2,  sc: 1.32, seed: 903, leanX:  0.12, hero: false },
      { x:  18.0, y: U.envTerrainY( 18.0,  3.6),  z:  3.6,  sc: 1.28, seed: 904, leanX: -0.12, hero: false },
      { x: -16.8, y: U.envTerrainY(-16.8, -15.5), z: -15.5, sc: 1.42, seed: 905, leanX:  0.16, hero: false },
      { x:  17.0, y: U.envTerrainY( 17.0, -15.0), z: -15.0, sc: 1.40, seed: 906, leanX: -0.16, hero: false },
      { x: -15.5, y: U.envTerrainY(-15.5, 13.8),  z: 13.8,  sc: 1.26, seed: 907, leanX:  0.10, hero: false },
      { x:  15.8, y: U.envTerrainY( 15.8, 13.4),  z: 13.4,  sc: 1.24, seed: 908, leanX: -0.10, hero: false },
      { x: -20.5, y: U.envTerrainY(-20.5, -24.0), z: -24.0, sc: 1.50, seed: 909, leanX:  0.18, hero: false },
      { x:  20.8, y: U.envTerrainY( 20.8, -23.5), z: -23.5, sc: 1.48, seed: 910, leanX: -0.18, hero: false },
      { x: -22.2, y: U.envTerrainY(-22.2, -11.0), z: -11.0, sc: 1.55, seed: 911, leanX:  0.14, hero: false },
      { x:  22.4, y: U.envTerrainY( 22.4, -10.5), z: -10.5, sc: 1.52, seed: 912, leanX: -0.14, hero: false }
    ];

    var trunkParts = [], crownClusters = [], weepingAnchors = [];
    var _up = new THREE.Vector3(0, 1, 0), _alt = new THREE.Vector3(1, 0, 0);
    var _tan = new THREE.Vector3(), _nrm = new THREE.Vector3(), _bin = new THREE.Vector3(), _prevN = new THREE.Vector3();

    function addSplineLimb(pts, r0, r1, sides, rings, rootY, flare, uvScale, opts) {
      opts = opts || {};
      var curve = new THREE.CatmullRomCurve3(pts);
      var pos = [], nor = [], uv = [], col = [], idx = [];
      var t0 = curve.getTangent(0).normalize();
      _prevN.copy(Math.abs(t0.y) > 0.9 ? _alt : _up).cross(t0).normalize();
      var barkTone = opts.tone !== undefined ? opts.tone : 1.0;
      var mossBoost = opts.moss !== undefined ? opts.moss : 1.0;
      var lastR = 0.85, lastG = 0.80, lastB = 0.78, lastPt = null;

      for (var i = 0; i <= rings; i++) {
        var t = i / rings, pt = curve.getPoint(t);
        lastPt = pt;
        _tan.copy(curve.getTangent(t)).normalize();
        _nrm.copy(_prevN).addScaledVector(_tan, -_prevN.dot(_tan));
        if (_nrm.lengthSq() < 1e-6) _nrm.copy(Math.abs(_tan.y) > 0.9 ? _alt : _up).cross(_tan);
        _nrm.normalize();
        _prevN.copy(_nrm);
        _bin.crossVectors(_tan, _nrm).normalize();

        var baseR = r0 + (r1 - r0) * Math.pow(t, 0.80);
        var buttress = flare && t < 0.34 ? Math.pow(1 - t / 0.34, 2) * flare : 0;
        var hRel = Math.max(0, Math.min(1, (pt.y - rootY) / 1.45));

        for (var s = 0; s <= sides; s++) {
          var u = s / sides, ang = u * TAU;
          var flute = buttress * (0.55 + 0.45 * Math.cos(ang * 5 + t * 2.1));
          var rad = Math.max(0.008, baseR + flute);
          var vx = Math.cos(ang), vz = Math.sin(ang);
          var dx = _nrm.x * vx + _bin.x * vz;
          var dy = _nrm.y * vx + _bin.y * vz;
          var dz = _nrm.z * vx + _bin.z * vz;

          pos.push(pt.x + dx * rad, pt.y + dy * rad, pt.z + dz * rad);
          nor.push(dx, dy, dz);
          uv.push(u, t * (uvScale || 1));

          /* Velvet moss collar at root flare / lower bark crevices transitioning to silver-warm / dark twigs */
          var mossPattern = Math.min(1.0, Math.max(0, 1.0 - hRel * 2.1) * mossBoost * (0.55 + 0.45 * Math.sin(ang * 3 + pt.x * 2.4 + t * 4.0)));
          var cr = (0.58 + 0.36 * hRel) * barkTone;
          var cg = (0.55 + 0.33 * hRel) * barkTone;
          var cb = (0.54 + 0.32 * hRel) * barkTone;
          if (mossPattern > 0.01) {
            cr = cr * (1 - mossPattern) + 0.18 * mossPattern;
            cg = cg * (1 - mossPattern) + 0.46 * mossPattern;
            cb = cb * (1 - mossPattern) + 0.22 * mossPattern;
          }
          col.push(cr, cg, cb);
          lastR = cr; lastG = cg; lastB = cb;
        }
      }

      var stride = sides + 1;
      for (var i2 = 0; i2 < rings; i2++) {
        for (var s2 = 0; s2 < sides; s2++) {
          var a = i2 * stride + s2, b = (i2 + 1) * stride + s2, c2 = b + 1, d2 = a + 1;
          idx.push(a, d2, c2, a, c2, b);
        }
      }

      if (opts.capTip && lastPt) {
        var tipIdx = (rings + 1) * stride;
        pos.push(lastPt.x + _tan.x * r1 * 1.1, lastPt.y + _tan.y * r1 * 1.1, lastPt.z + _tan.z * r1 * 1.1);
        nor.push(_tan.x, _tan.y, _tan.z);
        uv.push(0.5, uvScale || 1);
        col.push(lastR, lastG, lastB);
        var lastRing = rings * stride;
        for (var cs = 0; cs < sides; cs++) {
          idx.push(lastRing + cs, lastRing + cs + 1, tipIdx);
        }
      }

      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      trunkParts.push(g);
    }

    for (var ti = 0; ti < trees.length; ti++) {
      var T = trees[ti], rnd = U.rnd(T.seed), sc = T.sc, hero = T.hero;
      if (hero && T.y < 0.8) G.treeColliders.push({ x: T.x, z: T.z, r: 0.85 * sc });

      var sides = hero ? (isLow ? 8 : 10) : 6;
      var ringsT = hero ? (isLow ? 8 : 11) : 5;
      var rootCount = hero ? 5 : 3;

      /* 5 terrain-hugging buttress roots on hero maples, 3 root flares on outer mist-grove trees */
      for (var ri = 0; ri < rootCount; ri++) {
        var ra = (ri / rootCount) * TAU + (rnd() - 0.5) * 0.36;
        var kink = (rnd() - 0.5) * 0.42;
        var rLen = (hero ? (1.12 + rnd() * 0.36) : (0.76 + rnd() * 0.22)) * sc;
        var rKneeX = T.x + Math.cos(ra + kink * 0.5) * rLen * 0.42;
        var rKneeZ = T.z + Math.sin(ra + kink * 0.5) * rLen * 0.42;
        var rMidX = T.x + Math.cos(ra - kink * 0.3) * rLen * 0.74;
        var rMidZ = T.z + Math.sin(ra - kink * 0.3) * rLen * 0.74;
        var rTipX = T.x + Math.cos(ra + kink * 0.2) * rLen;
        var rTipZ = T.z + Math.sin(ra + kink * 0.2) * rLen;
        var rKneeY = U.envTerrainY(rKneeX, rKneeZ) + 0.12 * sc;
        var rMidY = U.envTerrainY(rMidX, rMidZ) + 0.025 * sc;
        var rTipY = U.envTerrainY(rTipX, rTipZ) - 0.22;
        addSplineLimb([
          new THREE.Vector3(T.x + Math.cos(ra) * 0.14 * sc, T.y + 0.48 * sc, T.z + Math.sin(ra) * 0.14 * sc),
          new THREE.Vector3(rKneeX, rKneeY, rKneeZ),
          new THREE.Vector3(rMidX, rMidY, rMidZ),
          new THREE.Vector3(rTipX, rTipY, rTipZ)
        ], 0.18 * sc, 0.036 * sc, hero ? 6 : 5, hero ? 6 : 4, T.y, 0.0, 0.75, { tone: 0.90, moss: 1.35 });
      }

      /* Smooth CatmullRomCurve3 spline-extruded S-curved gnarled trunk */
      var sZ1 = (rnd() - 0.5) * 0.48 * sc;
      var sZ2 = -sZ1 * 0.8 + (rnd() - 0.5) * 0.35 * sc;
      var p0 = new THREE.Vector3(T.x, T.y - 0.14, T.z);
      var p1 = new THREE.Vector3(T.x - T.leanX * 0.22 * sc, T.y + 0.86 * sc, T.z + sZ1);
      var p2 = new THREE.Vector3(T.x + T.leanX * 0.55 * sc, T.y + 1.78 * sc, T.z + sZ1 * 0.35);
      var p3 = new THREE.Vector3(T.x + T.leanX * 1.15 * sc, T.y + 2.58 * sc, T.z + sZ2);
      var p4 = new THREE.Vector3(T.x + T.leanX * 1.02 * sc, T.y + 3.16 * sc, T.z + sZ2 * 0.7);
      addSplineLimb([p0, p1, p2, p3, p4], 0.38 * sc, 0.165 * sc, sides, ringsT, T.y, hero ? 0.21 * sc : 0.08 * sc, 1.8, { tone: 1.05, moss: 1.2 });

      /* Primary sweeping bonsai shelves + curved secondary/tertiary dark twigs */
      var bCount = hero ? 5 : 4;
      for (var bi = 0; bi < bCount; bi++) {
        var ba = (bi / bCount) * TAU + (rnd() - 0.5) * 0.44;
        var spread = (hero ? (1.65 + rnd() * 0.72) : (1.32 + rnd() * 0.54)) * sc;
        var rise = (hero ? (0.48 + rnd() * 0.46) : (0.72 + rnd() * 0.48)) * sc;
        var bBase = p4.clone().lerp(p2, 0.08 + rnd() * 0.32);
        var curveA = ba + (bi % 2 === 0 ? 0.28 : -0.28);
        var bMid1 = new THREE.Vector3(
          bBase.x + Math.cos(curveA) * spread * 0.38 + T.leanX * 0.16,
          bBase.y + rise * 0.48,
          bBase.z + Math.sin(curveA) * spread * 0.38
        );
        var bMid2 = new THREE.Vector3(
          bBase.x + Math.cos(ba - (curveA - ba) * 0.35) * spread * 0.74 + T.leanX * 0.30,
          bBase.y + rise * 0.68,
          bBase.z + Math.sin(ba - (curveA - ba) * 0.35) * spread * 0.74
        );
        var bTip = new THREE.Vector3(
          bBase.x + Math.cos(ba) * spread + T.leanX * 0.42,
          bBase.y + rise,
          bBase.z + Math.sin(ba) * spread
        );
        addSplineLimb([bBase, bMid1, bMid2, bTip], 0.15 * sc, 0.038 * sc, hero ? 7 : 5, hero ? 6 : 4, T.y, 0, 1.1, { tone: 0.92, moss: 0.2, capTip: true });

        /* Light inner bMid1 cluster + layered outer bonsai shelf clouds at bMid2 & bTip */
        crownClusters.push({ x: bMid1.x, y: bMid1.y + 0.16 * sc, z: bMid1.z, r: (0.68 + rnd() * 0.20) * sc, countMul: hero ? 0.30 : 0.35, top: false, hero: hero, treeCenter: p4 });
        crownClusters.push({ x: bMid2.x, y: bMid2.y + 0.14 * sc, z: bMid2.z, r: (0.78 + rnd() * 0.24) * sc, countMul: 0.48, top: false, hero: hero, treeCenter: p4 });
        crownClusters.push({ x: bTip.x,  y: bTip.y + 0.10 * sc,  z: bTip.z,  r: (1.06 + rnd() * 0.34) * sc, countMul: 0.92, top: false, hero: hero, treeCenter: p4 });

        if (hero) {
          /* Weeping maple leaf tendrils along bough undersides (keep safe clearance above courtyard path) */
          if (Math.abs(bMid2.x) > 5.8 || bMid2.y > T.y + 2.45 * sc) {
            weepingAnchors.push({ x: bMid2.x, y: bMid2.y - 0.05 * sc, z: bMid2.z, sc: (0.82 + rnd() * 0.32) * sc, seed: rnd(), occ: 0.68 });
          }
          if (Math.abs(bTip.x) > 5.8 || bTip.y > T.y + 2.45 * sc) {
            weepingAnchors.push({ x: bTip.x, y: bTip.y - 0.04 * sc, z: bTip.z, sc: (0.90 + rnd() * 0.34) * sc, seed: rnd(), occ: 0.86 });
          }

          /* Curved secondary limbs + tertiary dark twigs */
          var secForks = [bMid1, bMid2];
          for (var sfi = 0; sfi < secForks.length; sfi++) {
            var sOrigin = secForks[sfi];
            var ba2 = ba + (sfi === 0 ? 0.62 : -0.64) + (rnd() - 0.5) * 0.24;
            var sLen = (0.88 + rnd() * 0.38) * sc;
            var bSubM = new THREE.Vector3(
              sOrigin.x + Math.cos(ba2 + 0.18) * sLen * 0.52,
              sOrigin.y + (0.26 + rnd() * 0.22) * sc,
              sOrigin.z + Math.sin(ba2 + 0.18) * sLen * 0.52
            );
            var bSub = new THREE.Vector3(
              sOrigin.x + Math.cos(ba2) * sLen,
              sOrigin.y + (0.50 + rnd() * 0.28) * sc,
              sOrigin.z + Math.sin(ba2) * sLen
            );
            addSplineLimb([sOrigin, bSubM, bSub], 0.076 * sc, 0.022 * sc, 5, 4, T.y, 0, 0.8, { tone: 0.68, moss: 0, capTip: true });
            crownClusters.push({ x: bSub.x, y: bSub.y + 0.08 * sc, z: bSub.z, r: (0.88 + rnd() * 0.30) * sc, countMul: 0.68, top: sfi === 1, hero: hero, treeCenter: p4 });

            if (Math.abs(bSub.x) > 5.8 || bSub.y > T.y + 2.45 * sc) {
              weepingAnchors.push({ x: bSub.x, y: bSub.y - 0.04 * sc, z: bSub.z, sc: (0.74 + rnd() * 0.28) * sc, seed: rnd(), occ: 0.82 });
            }

            /* 2 curved tertiary dark twigs nestled under/around each secondary cloud */
            var tertCount = isLow ? 1 : 2;
            for (var twi = 0; twi < tertCount; twi++) {
              var tOrig = twi === 0 ? bSubM : bSub;
              var twA = ba2 + (twi === 0 ? -0.58 : 0.42) + (rnd() - 0.5) * 0.2;
              var twLen = (0.38 + rnd() * 0.22) * sc;
              var twMid = new THREE.Vector3(
                tOrig.x + Math.cos(twA) * twLen * 0.52,
                tOrig.y + (0.10 + rnd() * 0.12) * sc,
                tOrig.z + Math.sin(twA) * twLen * 0.52
              );
              var twTip = new THREE.Vector3(
                tOrig.x + Math.cos(twA + 0.18) * twLen,
                tOrig.y + (0.14 + rnd() * 0.16) * sc,
                tOrig.z + Math.sin(twA + 0.18) * twLen
              );
              addSplineLimb([tOrig, twMid, twTip], 0.028 * sc, 0.009 * sc, 4, 3, T.y, 0, 0.5, { tone: 0.44, moss: 0, capTip: true });
            }
          }
        } else {
          /* Outer mist-grove secondary dark twig */
          var bgA = ba + (bi % 2 === 0 ? 0.55 : -0.55);
          var bgSub = new THREE.Vector3(bMid2.x + Math.cos(bgA) * 0.72 * sc, bMid2.y + 0.46 * sc, bMid2.z + Math.sin(bgA) * 0.72 * sc);
          addSplineLimb([bMid2, bgSub], 0.055 * sc, 0.018 * sc, 4, 3, T.y, 0, 0.6, { tone: 0.52, moss: 0, capTip: true });
        }
      }

      /* Crown apical fork limbs + layered dome canopy clouds */
      if (hero) {
        for (var ai = 0; ai < 2; ai++) {
          var aAng = (ai === 0 ? 0.25 : Math.PI + 0.25) + (rnd() - 0.5) * 0.4;
          var aMid = new THREE.Vector3(p4.x + Math.cos(aAng) * 0.36 * sc + T.leanX * 0.08, p4.y + 0.56 * sc, p4.z + Math.sin(aAng) * 0.36 * sc);
          var aTip = new THREE.Vector3(p4.x + Math.cos(aAng) * 0.68 * sc + T.leanX * 0.18, p4.y + 1.08 * sc, p4.z + Math.sin(aAng) * 0.68 * sc);
          addSplineLimb([p4, aMid, aTip], 0.10 * sc, 0.028 * sc, 5, 4, T.y, 0, 0.7, { tone: 0.68, moss: 0, capTip: true });
          crownClusters.push({ x: aMid.x, y: aMid.y + 0.14 * sc, z: aMid.z, r: (0.76 + rnd() * 0.18) * sc, countMul: 0.45, top: false, hero: true, treeCenter: p4 });
          crownClusters.push({ x: aTip.x, y: aTip.y + 0.12 * sc, z: aTip.z, r: (1.06 + rnd() * 0.24) * sc, countMul: 0.90, top: true, hero: true, treeCenter: p4 });
        }
      }
      crownClusters.push({ x: p4.x, y: p4.y + 0.38 * sc, z: p4.z, r: 1.08 * sc, countMul: 0.75, top: false, hero: hero, treeCenter: p4 });
      crownClusters.push({ x: p4.x + T.leanX * 0.32 * sc, y: p4.y + 1.56 * sc, z: p4.z, r: 1.42 * sc, countMul: 1.0, top: true, hero: hero, treeCenter: p4 });
    }

    /* 32-48 courtyard/berm crimson & dark-pine shrubs (zero solid sphere cores!) */
    var pRnd = U.rnd(654);
    var shrubAnchors = [];
    var shN = isLow ? 32 : 48;
    var shTries = 0;
    while (shrubAnchors.length < shN && shTries < shN * 6) {
      shTries++;
      var sideS = (shTries % 2 === 0 ? -1 : 1);
      var sx = sideS * (5.9 + pRnd() * 11.6);
      var sz = -13.8 + pRnd() * 28.4;
      if (U.clearEmber(sx, sz)) continue;
      if (Math.hypot(sx + 7.6, sz + 5.2) < 1.3 || Math.hypot(sx - 7.4, sz + 7.0) < 1.3) continue;
      if (Math.hypot(sx + 6.4, sz + 4.1) < 1.2 || Math.hypot(sx - 6.2, sz + 5.8) < 1.2) continue;
      var tooCloseTree = false;
      for (var tci = 0; tci < 8; tci++) {
        if (Math.hypot(sx - trees[tci].x, sz - trees[tci].z) < 1.35) { tooCloseTree = true; break; }
      }
      if (tooCloseTree) continue;

      var sy = U.envTerrainY(sx, sz);
      var sSc = 0.85 + pRnd() * 0.58;
      var isCrimson = (shrubAnchors.length % 3 !== 0);
      shrubAnchors.push({ x: sx, y: sy + 0.12, z: sz, sc: sSc, crimson: isCrimson });

      /* Delicate woody shrub stems anchored in soil (no sphere core) */
      var stemCount = isLow ? 2 : 3;
      for (var sti = 0; sti < stemCount; sti++) {
        var stAng = (sti / stemCount) * TAU + pRnd() * 0.8;
        var stLen = (0.34 + pRnd() * 0.24) * sSc;
        var stMidX = sx + Math.cos(stAng) * stLen * 0.5, stMidZ = sz + Math.sin(stAng) * stLen * 0.5;
        var stTipX = sx + Math.cos(stAng) * stLen, stTipZ = sz + Math.sin(stAng) * stLen;
        var stBase = new THREE.Vector3(sx, sy - 0.12, sz);
        var stMid = new THREE.Vector3(stMidX, U.envTerrainY(stMidX, stMidZ) + 0.10 * sSc, stMidZ);
        var stTip = new THREE.Vector3(stTipX, U.envTerrainY(stTipX, stTipZ) + (0.20 + pRnd() * 0.12) * sSc, stTipZ);
        addSplineLimb([stBase, stMid, stTip], 0.032 * sSc, 0.010 * sSc, 4, 2, sy, 0, 0.4, { tone: 0.42, moss: 0.5, capTip: true });
      }
    }

    /* Bark material & merged tree/twig/shrub-stem geometry */
    var bk = texBark(U);
    var barkMat = new THREE.MeshStandardMaterial({
      map: U.tex(THREE, bk.map, [2, 3], true, renderer),
      normalMap: U.tex(THREE, bk.normal, [2, 3], false, renderer),
      roughnessMap: U.tex(THREE, bk.rough, [2, 3], false, renderer),
      normalScale: new THREE.Vector2(1.60, 1.60),
      roughness: 0.86,
      metalness: 0.02,
      color: 0xb09690,
      vertexColors: true
    });
    barkMat.onBeforeCompile = function (sh) {
      sh.vertexShader = 'varying vec3 vBarkWorld;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvBarkWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;'
        );
      sh.fragmentShader = 'varying vec3 vBarkWorld;\n' +
        sh.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\n' +
          'float mossCollar = clamp((vColor.g - vColor.r) * 2.6, 0.0, 1.0);\n' +
          'roughnessFactor = mix(roughnessFactor, 0.94, mossCollar);'
        ).replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n' +
          'float bRim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.4);\n' +
          'float mossRimMask = clamp((vColor.g - vColor.r) * 2.8, 0.0, 1.0);\n' +
          'float warmProx = (1.0 - smoothstep(5.5, 16.5, length(vBarkWorld.xz - vec2(0.0, -4.0)))) * (1.0 - smoothstep(1.2, 4.8, vBarkWorld.y));\n' +
          'vec3 coolRim = vec3(0.12, 0.17, 0.22) * bRim * (1.0 - mossRimMask * 0.65);\n' +
          'vec3 warmRim = vec3(0.28, 0.13, 0.05) * bRim * warmProx;\n' +
          'vec3 mossGlow = vec3(0.05, 0.16, 0.08) * mossRimMask * (0.20 + 0.65 * bRim);\n' +
          'totalEmissiveRadiance += coolRim + warmRim + mossGlow;'
        );
    };
    var trunkMesh = new THREE.Mesh(U.merge(THREE, trunkParts), barkMat);
    trunkMesh.castShadow = true;
    trunkMesh.receiveShadow = true;
    parent.add(trunkMesh);

    /* Convex cupped 3-plane crossed foliage rosettes */
    function makeLeafClusterGeo() {
      var rots = [
        [0.24, 0.0, 0.08],
        [-0.18, Math.PI / 3, 0.22],
        [Math.PI * 0.36, -Math.PI / 3, -0.18]
      ];
      var sheets = [];
      for (var ri2 = 0; ri2 < rots.length; ri2++) {
        var pl = new THREE.PlaneGeometry(1.42, 1.42, 2, 2);
        var pp = pl.attributes.position;
        for (var vi2 = 0; vi2 < pp.count; vi2++) {
          var vx = pp.getX(vi2), vy = pp.getY(vi2);
          var r2 = Math.min(1, (vx * vx + vy * vy) / 0.9);
          pp.setZ(vi2, (1 - r2) * 0.18);
        }
        pl.rotateX(rots[ri2][0]);
        pl.rotateY(rots[ri2][1]);
        pl.rotateZ(rots[ri2][2]);
        sheets.push(pl);
      }
      var merged = U.merge(THREE, sheets);
      var p = merged.attributes.position, nr = merged.attributes.normal, nV = new THREE.Vector3();
      for (var vi = 0; vi < p.count; vi++) {
        nV.set(p.getX(vi), p.getY(vi) + 0.58, p.getZ(vi)).normalize();
        nr.setXYZ(vi, nV.x, nV.y, nV.z);
      }
      nr.needsUpdate = true;
      return merged;
    }

    /* Slender hanging weeping maple leaf tendrils along bough undersides */
    function makeWeepingTendrilGeo() {
      var cards = [];
      var tiers = [
        { y0: 0.04, y1: -0.52, w: 0.44, arch: 0.04 },
        { y0: -0.32, y1: -0.96, w: 0.34, arch: 0.11 }
      ];
      for (var ti2 = 0; ti2 < tiers.length; ti2++) {
        var tr = tiers[ti2];
        for (var cr = 0; cr < 2; cr++) {
          var pl = new THREE.PlaneGeometry(tr.w, tr.y0 - tr.y1, 2, 2);
          var pp = pl.attributes.position;
          var midY = (tr.y0 + tr.y1) * 0.5;
          for (var vi3 = 0; vi3 < pp.count; vi3++) {
            var lx = pp.getX(vi3);
            var ly = pp.getY(vi3) + midY;
            var dropFrac = Math.max(0, Math.min(1, -ly / 1.0));
            var cup = (1 - Math.min(1, (lx * lx) / (tr.w * tr.w * 0.25))) * 0.045;
            pp.setXYZ(vi3, lx, ly, cup + dropFrac * dropFrac * tr.arch);
          }
          pl.rotateY(cr * Math.PI * 0.5 + ti2 * 0.42);
          cards.push(pl);
        }
      }
      var merged = U.merge(THREE, cards);
      var p = merged.attributes.position, nr = merged.attributes.normal, nV = new THREE.Vector3();
      for (var vi4 = 0; vi4 < p.count; vi4++) {
        nV.set(p.getX(vi4), p.getY(vi4) * 0.35 + 0.65, p.getZ(vi4)).normalize();
        nr.setXYZ(vi4, nV.x, nV.y, nV.z);
      }
      nr.needsUpdate = true;
      return merged;
    }

    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    var scV = new THREE.Vector3(), posV = new THREE.Vector3(), cTmp = new THREE.Color();

    var heroLeafN = isLow ? 10 : 18;
    var bgLeafN = isLow ? 6 : 11;
    var shrubClust = isLow ? 3 : 4;
    var totalTreeCards = 0;
    for (var cp0 = 0; cp0 < crownClusters.length; cp0++) {
      var cc0 = crownClusters[cp0];
      cc0._n = Math.max(2, Math.round((cc0.hero ? heroLeafN : bgLeafN) * (cc0.countMul || 1)));
      totalTreeCards += cc0._n;
    }
    var totalCards = totalTreeCards + shrubAnchors.length * shrubClust;

    var cardGeo = makeLeafClusterGeo();
    var cTints = new Float32Array(totalCards * 3);
    var cSeeds = new Float32Array(totalCards);
    var cOcc = new Float32Array(totalCards);
    var cHang = new Float32Array(totalCards);
    var cMats = [];

    /* 6-stop wine-to-sakura-coral tint gradient + nocturnal dark-pine shrub palette */
    var leafCols = [0x3d0610, 0x6b0e1e, 0x9e1a2b, 0xc92c3b, 0xeb4c52, 0xff7b6d];
    var pineCols = [0x0c281e, 0x164231, 0x225a44, 0x2e7257];

    var ci = 0;
    for (var pi3 = 0; pi3 < crownClusters.length; pi3++) {
      var CP = crownClusters[pi3], nPer = CP._n;
      for (var k = 0; k < nPer; k++) {
        var theta = pRnd() * TAU, phi = Math.acos(2 * pRnd() - 1);
        var radFrac = 0.28 + pRnd() * 0.74, rad = CP.r * radFrac;
        var ox = Math.sin(phi) * Math.cos(theta) * rad * 1.24;
        var oy = Math.cos(phi) * rad * 0.68 + (CP.top ? 0.14 : 0.0);
        var oz = Math.sin(phi) * Math.sin(theta) * rad * 1.24;
        posV.set(CP.x + ox, CP.y + oy, CP.z + oz);
        e.set((pRnd() - 0.5) * 0.72, pRnd() * TAU, (pRnd() - 0.5) * 0.72);
        q.setFromEuler(e);
        /* smaller cards, more of them: at 1.5–2 m each they read as one
           cotton blob instead of leaf mass */
        var cs2 = (0.60 + pRnd() * 0.50) * (0.68 + CP.r * 0.34);
        scV.set(cs2, cs2 * (0.78 + pRnd() * 0.24), cs2);
        m4.compose(posV, q, scV);
        cMats.push(m4.clone());
        cSeeds[ci] = pRnd();
        cHang[ci] = 0.0;

        var coreDist = posV.distanceTo(CP.treeCenter);
        var aoVal = Math.max(0.28, Math.min(1.0, 0.22 + (coreDist / 3.4) * 0.56 + Math.max(0, oy / (CP.r + 0.01)) * 0.36));
        cOcc[ci] = CP.hero ? aoVal : aoVal * 0.66;

        var topPick = oy > 0.18 ? (CP.top ? 5 : 4) : (oy > -0.16 ? 3 : 1);
        cTmp.setHex(leafCols[Math.min(leafCols.length - 1, Math.max(0, topPick - (pRnd() > 0.56 ? 1 : 0)))]);
        cTints[ci * 3] = cTmp.r; cTints[ci * 3 + 1] = cTmp.g; cTints[ci * 3 + 2] = cTmp.b;
        ci++;
      }
    }

    for (var si2 = 0; si2 < shrubAnchors.length; si2++) {
      var SA = shrubAnchors[si2];
      for (var sk2 = 0; sk2 < shrubClust; sk2++) {
        var clX = SA.x + (pRnd() - 0.5) * 0.85 * SA.sc;
        var clZ = SA.z + (pRnd() - 0.5) * 0.85 * SA.sc;
        var clY = U.envTerrainY(clX, clZ) + 0.08 + pRnd() * 0.16 * SA.sc;
        posV.set(clX, clY, clZ);
        e.set((pRnd() - 0.5) * 0.5, pRnd() * TAU, (pRnd() - 0.5) * 0.5);
        q.setFromEuler(e);
        var sSc = SA.sc * (0.62 + pRnd() * 0.34);
        scV.set(sSc * 1.15, sSc * 0.74, sSc * 1.15);
        m4.compose(posV, q, scV);
        cMats.push(m4.clone());
        cSeeds[ci] = pRnd();
        cOcc[ci] = 0.64 + pRnd() * 0.34;
        cHang[ci] = 0.0;
        cTmp.setHex(SA.crimson ? leafCols[1 + (ci % 4)] : pineCols[ci % pineCols.length]);
        cTints[ci * 3] = cTmp.r; cTints[ci * 3 + 1] = cTmp.g; cTints[ci * 3 + 2] = cTmp.b;
        ci++;
      }
    }

    cardGeo.setAttribute('aTint', new THREE.InstancedBufferAttribute(cTints, 3));
    cardGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(cSeeds, 1));
    cardGeo.setAttribute('aOcc', new THREE.InstancedBufferAttribute(cOcc, 1));
    cardGeo.setAttribute('aHang', new THREE.InstancedBufferAttribute(cHang, 1));

    var leafTex = U.tex(THREE, texLeafCluster(U), null, true, renderer);
    var leafCardMat = new THREE.MeshStandardMaterial({
      map: leafTex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.74,
      metalness: 0.0
    });
    leafCardMat.onBeforeCompile = function (sh) {
      sh.uniforms.uT = _state.uniforms.uT;
      sh.uniforms.uReduce = _state.uniforms.uReduce;
      sh.vertexShader = 'attribute vec3 aTint;\nattribute float aSeed;\nattribute float aOcc;\nattribute float aHang;\n' +
        'uniform float uT, uReduce;\n' +
        'varying vec3 vLeafTint;\nvarying float vLeafH;\nvarying float vLeafOcc;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n' +
          'vLeafTint = aTint;\n' +
          'vLeafOcc = aOcc;\n' +
          'float normH = mix(clamp(transformed.y * 0.65 + 0.52, 0.0, 1.0), clamp(transformed.y + 1.05, 0.15, 1.0), aHang);\n' +
          'vLeafH = normH;\n' +
          'float hangDepth = clamp(-transformed.y, 0.0, 1.2) * aHang;\n' +
          'float lFl = sin(uT * 1.75 + aSeed * 6.2831 + transformed.x * 2.5) * (1.0 - uReduce);\n' +
          'float pendSway = sin(uT * 1.45 + aSeed * 6.2831 + transformed.y * 1.8) * (1.0 - uReduce) * hangDepth;\n' +
          'transformed.x += mix(lFl * 0.055, pendSway * 0.13, aHang);\n' +
          'transformed.z += pendSway * 0.09;\n' +
          'transformed.y += cos(uT * 1.3 + aSeed * 4.1) * (1.0 - uReduce) * 0.032 * (1.0 - aHang * 0.7);'
        );
      sh.fragmentShader = 'varying vec3 vLeafTint;\nvarying float vLeafH;\nvarying float vLeafOcc;\n' +
        sh.fragmentShader.replace(
          '#include <color_fragment>',
          '#include <color_fragment>\n' +
          'diffuseColor.rgb *= mix(vLeafTint * 0.42, vLeafTint * 1.34, vLeafH) * mix(0.40, 1.15, vLeafOcc);'
        ).replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n' +
          'float lRim = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.3);\n' +
          'float isCrimson = smoothstep(0.0, 0.08, vLeafTint.r - vLeafTint.g);\n' +
          'vec3 rimTint = mix(vec3(0.24, 0.56, 0.52), mix(vLeafTint * 0.65, vec3(0.95, 0.38, 0.44), 0.55), isCrimson);\n' +
          'totalEmissiveRadiance += (vLeafTint * 0.11 + rimTint * (0.26 * lRim * vLeafH)) * vLeafOcc;'
        );
    };

    var cardInst = new THREE.InstancedMesh(cardGeo, leafCardMat, totalCards);
    for (var ci2 = 0; ci2 < totalCards; ci2++) cardInst.setMatrixAt(ci2, cMats[ci2]);
    cardInst.instanceMatrix.needsUpdate = true;
    cardInst.castShadow = false;
    cardInst.receiveShadow = true;
    cardInst.frustumCulled = false;
    parent.add(cardInst);

    /* Slender hanging weeping maple leaf tendrils sharing leafCardMat */
    var tendrilN = weepingAnchors.length;
    if (tendrilN > 0) {
      var tendrilGeo = makeWeepingTendrilGeo();
      var tTints = new Float32Array(tendrilN * 3);
      var tSeeds = new Float32Array(tendrilN);
      var tOcc = new Float32Array(tendrilN);
      var tHang = new Float32Array(tendrilN);
      var tendrilInst = new THREE.InstancedMesh(tendrilGeo, leafCardMat, tendrilN);
      for (var wti = 0; wti < tendrilN; wti++) {
        var WA = weepingAnchors[wti];
        posV.set(WA.x, WA.y, WA.z);
        e.set((pRnd() - 0.5) * 0.12, pRnd() * TAU, (pRnd() - 0.5) * 0.12);
        q.setFromEuler(e);
        scV.set(WA.sc, WA.sc * (0.85 + pRnd() * 0.35), WA.sc);
        m4.compose(posV, q, scV);
        tendrilInst.setMatrixAt(wti, m4);

        tSeeds[wti] = WA.seed;
        tOcc[wti] = WA.occ;
        tHang[wti] = 1.0;
        cTmp.setHex(leafCols[2 + (wti % 4)]);
        tTints[wti * 3] = cTmp.r; tTints[wti * 3 + 1] = cTmp.g; tTints[wti * 3 + 2] = cTmp.b;
      }
      tendrilGeo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tTints, 3));
      tendrilGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(tSeeds, 1));
      tendrilGeo.setAttribute('aOcc', new THREE.InstancedBufferAttribute(tOcc, 1));
      tendrilGeo.setAttribute('aHang', new THREE.InstancedBufferAttribute(tHang, 1));
      tendrilInst.instanceMatrix.needsUpdate = true;
      tendrilInst.castShadow = false;
      tendrilInst.receiveShadow = true;
      tendrilInst.frustumCulled = false;
      parent.add(tendrilInst);
    }

    /* Drifting spiral falling maple blossoms */
    var fPetN = isLow ? 72 : 140;
    var fPetGeo = new THREE.PlaneGeometry(0.12, 0.14, 2, 1);
    var fpp = fPetGeo.attributes.position;
    for (var fvi = 0; fvi < fpp.count; fvi++) {
      var fpx = fpp.getX(fvi);
      fpp.setZ(fvi, Math.abs(fpx) * 0.28);
    }
    fPetGeo.computeVertexNormals();

    var fPetMat = new THREE.MeshStandardMaterial({
      map: U.tex(THREE, texSinglePetal(U), null, true, renderer),
      transparent: true,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.55,
      metalness: 0.0,
      emissive: 0x5c1420,
      emissiveIntensity: 0.55
    });
    var fPetInst = new THREE.InstancedMesh(fPetGeo, fPetMat, fPetN);
    var pList = [];
    for (var fpi = 0; fpi < fPetN; fpi++) {
      var ht = trees[fpi % 8];
      var initAng = pRnd() * TAU;
      var initR = 0.6 + pRnd() * 2.8;
      pList.push({
        x: ht.x + Math.cos(initAng) * initR,
        y: ht.y + 0.4 + pRnd() * 4.5,
        z: ht.z + Math.sin(initAng) * initR,
        bx: ht.x,
        by: ht.y,
        bz: ht.z,
        vy: 0.24 + pRnd() * 0.32,
        ph: pRnd() * TAU,
        sp: 0.85 + pRnd() * 1.15,
        sc: 0.82 + pRnd() * 0.64,
        spiralR: 0.38 + pRnd() * 0.55,
        spiralSp: (pRnd() > 0.5 ? 1 : -1) * (1.1 + pRnd() * 1.4)
      });
      cTmp.setHex(leafCols[3 + (fpi % 3)]);
      fPetInst.setColorAt(fpi, cTmp);
    }
    if (fPetInst.instanceColor) fPetInst.instanceColor.needsUpdate = true;
    fPetInst.frustumCulled = false;
    parent.add(fPetInst);

    G.petalInst = fPetInst;
    G.petalList = pList;
    _state.petalInst = fPetInst;
    _state.petalList = pList;

    /* Populate initial blossom transforms so frame 0 renders cleanly even before updateTrees */
    updateTrees(_state.uniforms.uT.value, 0, REDUCE);
  }

  function updateTrees(t, simDt, REDUCE) {
    var time = typeof t === 'number' ? t : 0;
    var dt = typeof simDt === 'number' ? simDt : 0;
    _state.uniforms.uT.value = time;
    _state.uniforms.uReduce.value = REDUCE ? 1.0 : 0.0;

    var inst = _state.petalInst;
    var list = _state.petalList;
    var ps = _state.scratch;
    if (!inst || !list || !list.length || !ps) return;

    for (var pi = 0; pi < list.length; pi++) {
      var pt = list[pi];
      if (!REDUCE && dt > 0) {
        pt.y -= pt.vy * dt;
        if (pt.y < pt.by + 0.06) {
          pt.y = pt.by + 4.4 + (pi % 5) * 0.26;
          pt.x = pt.bx + Math.sin(pi * 2.1 + time * 0.1) * 2.8;
          pt.z = pt.bz + Math.cos(pi * 1.7 + time * 0.1) * 2.8;
        }
      }
      var spiralAng = REDUCE ? pt.ph : (time * pt.spiralSp + pt.ph);
      var spiralAmp = REDUCE ? 0 : pt.spiralR * (0.75 + 0.25 * Math.sin(time * 0.7 + pt.ph));
      var swX = Math.cos(spiralAng) * spiralAmp + (REDUCE ? 0 : Math.sin(time * pt.sp * 0.6 + pt.ph) * 0.18);
      var swZ = Math.sin(spiralAng) * spiralAmp + (REDUCE ? 0 : Math.cos(time * pt.sp * 0.5 + pt.ph) * 0.18);

      ps.p.set(pt.x + swX, pt.y, pt.z + swZ);
      ps.e.set(
        REDUCE ? 0.42 : (time * pt.sp + pt.ph),
        REDUCE ? (pi * 0.7) : spiralAng,
        REDUCE ? 0.22 : (Math.sin(time * 1.2 + pt.ph) * 0.85)
      );
      ps.q.setFromEuler(ps.e);
      ps.s.setScalar(pt.sc);
      ps.m.compose(ps.p, ps.q, ps.s);
      inst.setMatrixAt(pi, ps.m);
    }
    inst.instanceMatrix.needsUpdate = true;
  }

  W.buildTrees = buildTrees;
  W.updateTrees = updateTrees;
})(typeof window !== 'undefined' ? window : globalThis);
