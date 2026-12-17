(function (root) {
  'use strict';

  var W = root.WalkEnv = root.WalkEnv || {};

  var _state = null;

  /* Preallocated scratch objects for zero-allocation per-frame updates */
  var _m4 = null;
  var _q = null;
  var _qBase = null;
  var _qTilt = null;
  var _e = null;
  var _p = null;
  var _sc = null;
  var _col = null;

  function ensureScratch(THREE) {
    if (_m4) return;
    _m4 = new THREE.Matrix4();
    _q = new THREE.Quaternion();
    _qBase = new THREE.Quaternion();
    _qTilt = new THREE.Quaternion();
    _e = new THREE.Euler();
    _p = new THREE.Vector3();
    _sc = new THREE.Vector3();
    _col = new THREE.Color();
  }

  function hdrColor(THREE, r, g, b) {
    return new THREE.Color().setRGB(r, g, b);
  }

  /* --------------------------------------------------------------------------
     Procedural PBR Texture Generators
     -------------------------------------------------------------------------- */
  function makeAshlarGraniteTex(U) {
    var S = 512;
    var rnd = U.rnd(407);
    var n = U.noise(411);
    var c = U.cvs(S, S), x = U.ctx(c);
    var h = U.cvs(S, S), hx = U.ctx(h);
    var r = U.cvs(S, S), rx = U.ctx(r);

    x.fillStyle = '#333b40';
    x.fillRect(0, 0, S, S);
    hx.fillStyle = '#868686';
    hx.fillRect(0, 0, S, S);
    rx.fillStyle = '#c8c8c8';
    rx.fillRect(0, 0, S, S);

    /* Subtle ashlar slab block variations + recessed masonry joints */
    var rows = 4, cols = 4, rh = S / rows, cw = S / cols;
    for (var row = 0; row < rows; row++) {
      var shift = (row % 2) * (cw * 0.5);
      for (var col = -1; col <= cols; col++) {
        var bx = col * cw + shift;
        var by = row * rh;
        var pad = 3.5;
        var bw = cw - pad * 2;
        var bh = rh - pad * 2;
        var tone = 0.84 + rnd() * 0.34;
        var cr = Math.round(54 * tone), cg = Math.round(62 * tone), cb = Math.round(67 * tone);

        x.fillStyle = 'rgb(' + cr + ',' + cg + ',' + cb + ')';
        x.fillRect(bx + pad, by + pad, bw, bh);

        /* Chiseled top/left lit edge + recessed joint shadow */
        x.strokeStyle = 'rgba(176,196,208,' + (0.14 + rnd() * 0.10) + ')';
        x.lineWidth = 2;
        x.beginPath();
        x.moveTo(bx + pad + 1, by + pad + bh - 1);
        x.lineTo(bx + pad + 1, by + pad + 1);
        x.lineTo(bx + pad + bw - 1, by + pad + 1);
        x.stroke();

        x.strokeStyle = 'rgba(8,12,16,0.68)';
        x.beginPath();
        x.moveTo(bx + pad + 1, by + pad + bh - 1);
        x.lineTo(bx + pad + bw - 1, by + pad + bh - 1);
        x.lineTo(bx + pad + bw - 1, by + pad + 1);
        x.stroke();

        var hv = Math.round(140 + rnd() * 44);
        hx.fillStyle = 'rgb(' + hv + ',' + hv + ',' + hv + ')';
        hx.fillRect(bx + pad, by + pad, bw, bh);

        hx.strokeStyle = '#2c2c2c';
        hx.lineWidth = 5;
        hx.strokeRect(bx + 0.5, by + 0.5, cw - 1, rh - 1);

        var rv = Math.round(156 + rnd() * 54);
        rx.fillStyle = 'rgb(' + rv + ',' + rv + ',' + rv + ')';
        rx.fillRect(bx + pad, by + pad, bw, bh);
      }
    }

    /* 3-population granite mineral speckle (feldspar, quartz, black mica) */
    function speck(count, alphaFn, minR, maxR, hiCol) {
      for (var i = 0; i < count; i++) {
        var sr = minR + rnd() * (maxR - minR);
        var px = rnd() * S, py = rnd() * S;
        x.fillStyle = alphaFn(rnd);
        x.beginPath();
        x.ellipse(px, py, sr, sr * (0.6 + rnd() * 0.7), rnd() * Math.PI * 2, 0, Math.PI * 2);
        x.fill();
        if (hiCol) {
          hx.fillStyle = hiCol;
          hx.beginPath();
          hx.arc(px, py, sr * 0.85, 0, Math.PI * 2);
          hx.fill();
        }
      }
    }
    speck(2400, function (rFn) { return 'rgba(205,212,210,' + (0.07 + rFn() * 0.16) + ')'; }, 0.6, 2.3, 'rgba(255,255,255,0.12)');
    speck(1400, function (rFn) { return 'rgba(128,140,142,' + (0.08 + rFn() * 0.16) + ')'; }, 0.7, 2.6, null);
    speck(1000, function (rFn) { return 'rgba(10,13,16,' + (0.14 + rFn() * 0.30) + ')'; }, 0.5, 2.0, 'rgba(0,0,0,0.18)');

    /* Point-chisel dressing marks */
    for (var ci = 0; ci < 180; ci++) {
      var cx2 = rnd() * S, cy2 = rnd() * S, len = 6 + rnd() * 20, ang = -0.22 + rnd() * 0.44;
      x.save(); x.translate(cx2, cy2); x.rotate(ang);
      x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(0, 0, len, 1.4);
      x.fillStyle = 'rgba(210,220,218,0.09)'; x.fillRect(0, 1.4, len, 1.0);
      x.restore();
      hx.save(); hx.translate(cx2, cy2); hx.rotate(ang);
      hx.fillStyle = 'rgba(0,0,0,0.28)'; hx.fillRect(0, 0, len, 1.4);
      hx.fillStyle = 'rgba(255,255,255,0.22)'; hx.fillRect(0, 1.4, len, 1.0);
      hx.restore();
    }

    /* Micro-grain, damp water darkening, and height-driven moss in recessed joints */
    var im = x.getImageData(0, 0, S, S), id = im.data;
    var hm = hx.getImageData(0, 0, S, S), hd = hm.data;
    var rm = rx.getImageData(0, 0, S, S), rd = rm.data;
    for (var py = 0; py < S; py++) {
      for (var px = 0; px < S; px++) {
        var idx = (py * S + px) * 4;
        var gGrain = U.fbm(n, px * 0.055, py * 0.055, 3, 2.05, 0.5);
        var damp = U.fbm(n, px * 0.02 + 7.1, py * 0.02 + 3.4, 2, 2.0, 0.5);
        var hVal = hd[idx] / 255;
        var moss = Math.max(0, Math.min(1, (0.48 - hVal) * 3.8)) * (0.45 + 0.55 * gGrain);

        var r0 = id[idx] + (gGrain - 0.5) * 18;
        var g0 = id[idx + 1] + (gGrain - 0.46) * 20;
        var b0 = id[idx + 2] + (gGrain - 0.5) * 19;

        /* Damp slate sheen patches */
        var wet = damp > 0.54 ? (damp - 0.54) * 1.4 : 0;
        r0 *= (1 - wet * 0.25);
        g0 *= (1 - wet * 0.22);
        b0 *= (1 - wet * 0.16);

        id[idx] = Math.max(0, Math.min(255, r0 * (1 - moss * 0.72) + 28 * moss * 0.72));
        id[idx + 1] = Math.max(0, Math.min(255, g0 * (1 - moss * 0.65) + 52 * moss * 0.75));
        id[idx + 2] = Math.max(0, Math.min(255, b0 * (1 - moss * 0.72) + 32 * moss * 0.72));

        hd[idx] = hd[idx + 1] = hd[idx + 2] = Math.max(0, Math.min(255, hd[idx] + (gGrain - 0.5) * 34));
        var rOut = rd[idx] * (1 - wet * 0.48) + moss * 65;
        rd[idx] = rd[idx + 1] = rd[idx + 2] = Math.max(24, Math.min(255, rOut));
      }
    }
    x.putImageData(im, 0, 0);
    hx.putImageData(hm, 0, 0);
    rx.putImageData(rm, 0, 0);

    return { map: c, normal: U.normFromHeight(h, 2.6), rough: r };
  }

  function makeMonolithGraniteTex(U) {
    var S = 256;
    var rnd = U.rnd(433);
    var n = U.noise(439);
    var c = U.cvs(S, S), x = U.ctx(c);
    var h = U.cvs(S, S), hx = U.ctx(h);
    var r = U.cvs(S, S), rx = U.ctx(r);

    x.fillStyle = '#384044';
    x.fillRect(0, 0, S, S);
    hx.fillStyle = '#828282';
    hx.fillRect(0, 0, S, S);
    rx.fillStyle = '#d4d4d4';
    rx.fillRect(0, 0, S, S);

    /* 3-tone granite crystal grain (feldspar, quartz, mica) with zero masonry joints */
    function speck(count, alphaFn, minR, maxR, hiCol) {
      for (var i = 0; i < count; i++) {
        var sr = minR + rnd() * (maxR - minR);
        var px = rnd() * S, py = rnd() * S;
        x.fillStyle = alphaFn(rnd);
        x.beginPath();
        x.ellipse(px, py, sr, sr * (0.6 + rnd() * 0.7), rnd() * Math.PI * 2, 0, Math.PI * 2);
        x.fill();
        if (hiCol) {
          hx.fillStyle = hiCol;
          hx.beginPath();
          hx.arc(px, py, sr * 0.85, 0, Math.PI * 2);
          hx.fill();
        }
      }
    }
    speck(1400, function (rFn) { return 'rgba(208,214,210,' + (0.07 + rFn() * 0.18) + ')'; }, 0.5, 2.0, 'rgba(255,255,255,0.12)');
    speck(900, function (rFn) { return 'rgba(130,142,142,' + (0.08 + rFn() * 0.16) + ')'; }, 0.6, 2.2, null);
    speck(700, function (rFn) { return 'rgba(10,12,15,' + (0.14 + rFn() * 0.30) + ')'; }, 0.5, 1.8, 'rgba(0,0,0,0.16)');

    for (var ci = 0; ci < 110; ci++) {
      var cx2 = rnd() * S, cy2 = rnd() * S, len = 4 + rnd() * 14, ang = -0.24 + rnd() * 0.48;
      x.save(); x.translate(cx2, cy2); x.rotate(ang);
      x.fillStyle = 'rgba(0,0,0,0.20)'; x.fillRect(0, 0, len, 1.2);
      x.fillStyle = 'rgba(212,220,218,0.09)'; x.fillRect(0, 1.2, len, 0.9);
      x.restore();
      hx.save(); hx.translate(cx2, cy2); hx.rotate(ang);
      hx.fillStyle = 'rgba(0,0,0,0.24)'; hx.fillRect(0, 0, len, 1.2);
      hx.fillStyle = 'rgba(255,255,255,0.20)'; hx.fillRect(0, 1.2, len, 0.9);
      hx.restore();
    }

    var im = x.getImageData(0, 0, S, S), id = im.data;
    var hm = hx.getImageData(0, 0, S, S), hd = hm.data;
    for (var py = 0; py < S; py++) {
      for (var px = 0; px < S; px++) {
        var idx = (py * S + px) * 4;
        var gn = U.fbm(n, px * 0.06, py * 0.06, 3, 2.05, 0.5);
        var moss = Math.max(0, Math.min(1, (0.47 - hd[idx] / 255) * 3.2)) * (0.4 + 0.6 * gn);
        id[idx] = Math.max(0, Math.min(255, (id[idx] + (gn - 0.5) * 16) * (1 - moss * 0.7) + 28 * moss * 0.7));
        id[idx + 1] = Math.max(0, Math.min(255, (id[idx + 1] + (gn - 0.45) * 18) * (1 - moss * 0.65) + 52 * moss * 0.75));
        id[idx + 2] = Math.max(0, Math.min(255, (id[idx + 2] + (gn - 0.5) * 16) * (1 - moss * 0.7) + 32 * moss * 0.7));
      }
    }
    x.putImageData(im, 0, 0);
    return { map: c, normal: U.normFromHeight(h, 2.5), rough: r };
  }

  function makeMortarRiserTex(U) {
    var S = 256;
    var rnd = U.rnd(523);
    var n = U.noise(527);
    var c = U.cvs(S, S), x = U.ctx(c);
    var h = U.cvs(S, S), hx = U.ctx(h);
    var r = U.cvs(S, S), rx = U.ctx(r);

    x.fillStyle = '#182024';
    x.fillRect(0, 0, S, S);
    hx.fillStyle = '#626262';
    hx.fillRect(0, 0, S, S);
    rx.fillStyle = '#a8a8a8';
    rx.fillRect(0, 0, S, S);

    /* Dressed vertical riser courses with dark damp mortar seams */
    var cols = 5, cw = S / cols;
    for (var col = 0; col < cols; col++) {
      var bx = col * cw + 3;
      var bw = cw - 6;
      var tone = 0.8 + rnd() * 0.35;
      x.fillStyle = 'rgb(' + Math.round(31 * tone) + ',' + Math.round(39 * tone) + ',' + Math.round(44 * tone) + ')';
      x.fillRect(bx, 4, bw, S - 8);
      hx.fillStyle = 'rgb(' + Math.round(132 + rnd() * 35) + ',132,132)';
      hx.fillRect(bx, 4, bw, S - 8);
    }

    /* Rain seepage streaks running vertically down riser face + mossy top/bottom lips */
    for (var si = 0; si < 42; si++) {
      var sx = rnd() * S, sw = 1.5 + rnd() * 4.5, sl = S * (0.35 + rnd() * 0.65);
      var sg = x.createLinearGradient(0, 0, 0, sl);
      sg.addColorStop(0, 'rgba(6,10,12,0.52)');
      sg.addColorStop(1, 'rgba(6,10,12,0)');
      x.fillStyle = sg;
      x.fillRect(sx, 0, sw, sl);
    }

    /* Emerald moss bands along bottom & top mortar crevices */
    var im = x.getImageData(0, 0, S, S), id = im.data;
    for (var py = 0; py < S; py++) {
      var vNorm = py / S;
      var edgeProx = Math.max(Math.max(0, 1 - vNorm / 0.28), Math.max(0, (vNorm - 0.78) / 0.22));
      for (var px = 0; px < S; px++) {
        var idx = (py * S + px) * 4;
        var gn = U.fbm(n, px * 0.08, py * 0.08, 3, 2.1, 0.5);
        var moss = Math.max(0, Math.min(1, edgeProx * (0.4 + gn * 0.9) - 0.15));
        id[idx] = Math.round(id[idx] * (1 - moss) + 22 * moss);
        id[idx + 1] = Math.round(id[idx + 1] * (1 - moss) + 50 * moss);
        id[idx + 2] = Math.round(id[idx + 2] * (1 - moss) + 28 * moss);
      }
    }
    x.putImageData(im, 0, 0);
    return { map: c, normal: U.normFromHeight(h, 2.4), rough: r };
  }

  function makeVermilionLacquerTex(U) {
    var S = 256;
    var rnd = U.rnd(613);
    var n = U.noise(617);
    var c = U.cvs(S, S), x = U.ctx(c);
    var h = U.cvs(S, S), hx = U.ctx(h);
    var r = U.cvs(S, S), rx = U.ctx(r);

    x.fillStyle = '#6c140e';
    x.fillRect(0, 0, S, S);
    hx.fillStyle = '#808080';
    hx.fillRect(0, 0, S, S);
    rx.fillStyle = '#787878';
    rx.fillRect(0, 0, S, S);

    /* Subtle vertical cedar grain showing beneath aged urushi lacquer */
    for (var i = 0; i < 95; i++) {
      var gx = rnd() * S, gw = 0.8 + rnd() * 2.2;
      x.fillStyle = rnd() > 0.35 ? 'rgba(38,10,8,0.28)' : 'rgba(176,42,26,0.22)';
      x.fillRect(gx, 0, gw, S);
      hx.fillStyle = rnd() > 0.5 ? '#6e6e6e' : '#929292';
      hx.fillRect(gx, 0, gw, S);
    }

    /* Fine rain-streak patina and lacquer crazing */
    for (var k = 0; k < 36; k++) {
      var sx = rnd() * S, sy = rnd() * S, ln = 24 + rnd() * 90;
      x.fillStyle = 'rgba(20,8,8,0.24)';
      x.fillRect(sx, sy, 1 + rnd() * 2, ln);
      rx.fillStyle = 'rgba(210,210,210,0.35)';
      rx.fillRect(sx, sy, 1 + rnd() * 2, ln);
    }

    var im = x.getImageData(0, 0, S, S), id = im.data;
    for (var py = 0; py < S; py++) {
      for (var px = 0; px < S; px++) {
        var idx = (py * S + px) * 4;
        var gn = U.fbm(n, px * 0.04, py * 0.09, 2, 2.0, 0.5);
        id[idx] = Math.max(0, Math.min(255, id[idx] + (gn - 0.5) * 28));
        id[idx + 1] = Math.max(0, Math.min(255, id[idx + 1] + (gn - 0.5) * 10));
        id[idx + 2] = Math.max(0, Math.min(255, id[idx + 2] + (gn - 0.5) * 8));
      }
    }
    x.putImageData(im, 0, 0);
    return { map: c, normal: U.normFromHeight(h, 1.5), rough: r };
  }

  function makeCharredTimberTex(U) {
    var S = 256;
    var rnd = U.rnd(709);
    var c = U.cvs(S, S), x = U.ctx(c);
    var h = U.cvs(S, S), hx = U.ctx(h);
    var r = U.cvs(S, S), rx = U.ctx(r);

    x.fillStyle = '#1d1613';
    x.fillRect(0, 0, S, S);
    hx.fillStyle = '#808080';
    hx.fillRect(0, 0, S, S);
    rx.fillStyle = '#c2c2c2';
    rx.fillRect(0, 0, S, S);

    for (var i = 0; i < 110; i++) {
      var gx = rnd() * S, gw = 0.8 + rnd() * 2.5;
      x.fillStyle = rnd() > 0.45 ? 'rgba(64,46,38,0.34)' : 'rgba(8,6,5,0.55)';
      x.fillRect(gx, 0, gw, S);
      hx.fillStyle = rnd() > 0.5 ? '#9c9c9c' : '#5e5e5e';
      hx.fillRect(gx, 0, gw, S);
    }
    return { map: c, normal: U.normFromHeight(h, 1.8), rough: r };
  }

  function makeAgedCopperTex(U) {
    var S = 256;
    var rnd = U.rnd(811);
    var n = U.noise(813);
    var c = U.cvs(S, S), x = U.ctx(c);
    var h = U.cvs(S, S), hx = U.ctx(h);
    var r = U.cvs(S, S), rx = U.ctx(r);

    x.fillStyle = '#24352f';
    x.fillRect(0, 0, S, S);
    hx.fillStyle = '#808080';
    hx.fillRect(0, 0, S, S);
    rx.fillStyle = '#7c7c7c';
    rx.fillRect(0, 0, S, S);

    /* Standing copper seam ribs */
    for (var ri = 0; ri < 8; ri++) {
      var sx = (ri / 8) * S;
      x.fillStyle = 'rgba(20,24,22,0.75)';
      x.fillRect(sx, 0, 3, S);
      x.fillStyle = 'rgba(130,178,162,0.28)';
      x.fillRect(sx + 3, 0, 2, S);
      hx.fillStyle = '#d4d4d4';
      hx.fillRect(sx, 0, 3, S);
    }

    var im = x.getImageData(0, 0, S, S), id = im.data;
    var rm = rx.getImageData(0, 0, S, S), rd = rm.data;
    for (var py = 0; py < S; py++) {
      for (var px = 0; px < S; px++) {
        var idx = (py * S + px) * 4;
        var pat = U.fbm(n, px * 0.045, py * 0.045, 3, 2.05, 0.5);
        var verdigris = Math.max(0, Math.min(1, (pat - 0.36) * 2.1));
        /* Blend oxidized dark bronze with weathered teal-verdigris patina */
        id[idx] = Math.round(46 * (1 - verdigris) + 44 * verdigris);
        id[idx + 1] = Math.round(36 * (1 - verdigris) + 86 * verdigris);
        id[idx + 2] = Math.round(28 * (1 - verdigris) + 78 * verdigris);
        var ro = Math.round(88 * (1 - verdigris) + 178 * verdigris + (rnd() - 0.5) * 14);
        rd[idx] = rd[idx + 1] = rd[idx + 2] = Math.max(40, Math.min(240, ro));
      }
    }
    x.putImageData(im, 0, 0);
    rx.putImageData(rm, 0, 0);
    return { map: c, normal: U.normFromHeight(h, 2.0), rough: r };
  }

  function makeShojiPaneTex(U) {
    var S = 256;
    var c = U.cvs(S, S), x = U.ctx(c);
    var g = x.createRadialGradient(S * 0.5, S * 0.52, S * 0.05, S * 0.5, S * 0.5, S * 0.72);
    g.addColorStop(0, '#fff4cf');
    g.addColorStop(0.45, '#ffbe66');
    g.addColorStop(0.85, '#d96926');
    g.addColorStop(1, '#8c3214');
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);

    /* Delicate kumiko wood lattice bars + inner traditional diamond motif */
    x.strokeStyle = '#1b110d';
    x.lineWidth = 10;
    x.strokeRect(5, 5, S - 10, S - 10);

    x.lineWidth = 6;
    for (var i = 1; i <= 2; i++) {
      var p = (i / 3) * S;
      x.beginPath(); x.moveTo(p, 0); x.lineTo(p, S); x.stroke();
      x.beginPath(); x.moveTo(0, p); x.lineTo(S, p); x.stroke();
    }
    x.lineWidth = 4;
    x.beginPath();
    x.moveTo(S * 0.5, 16); x.lineTo(S - 16, S * 0.5);
    x.lineTo(S * 0.5, S - 16); x.lineTo(16, S * 0.5);
    x.closePath();
    x.stroke();
    return c;
  }

  function makeLightPoolTex(U) {
    var S = 256;
    var c = U.cvs(S, S), x = U.ctx(c);
    var g = x.createRadialGradient(S * 0.5, S * 0.5, 0, S * 0.5, S * 0.5, S * 0.5);
    g.addColorStop(0.0, 'rgba(255, 200, 120, 0.55)');
    g.addColorStop(0.28, 'rgba(255, 145, 65, 0.34)');
    g.addColorStop(0.55, 'rgba(255, 118, 48, 0.16)');
    g.addColorStop(0.70, 'rgba(255, 162, 84, 0.20)');
    g.addColorStop(0.84, 'rgba(235, 95, 36, 0.06)');
    g.addColorStop(1.0, 'rgba(200, 70, 24, 0.0)');
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
    return c;
  }

  /* --------------------------------------------------------------------------
     Procedural Geometry Helpers
     -------------------------------------------------------------------------- */
  function pushQuad(pos, uv, idx, v0, v1, v2, v3, uScale, vScale) {
    var base = pos.length / 3;
    pos.push(
      v0[0], v0[1], v0[2],
      v1[0], v1[1], v1[2],
      v2[0], v2[1], v2[2],
      v3[0], v3[1], v3[2]
    );
    uv.push(0, 0, uScale, 0, uScale, vScale, 0, vScale);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /* Closed tapered rectangular prism centered at (0, 0, 0) in Y [-h/2, h/2] */
  function taperedPrismGeo(THREE, wBot, dBot, wTop, dTop, h, uvScale) {
    var hw0 = wBot * 0.5, hd0 = dBot * 0.5;
    var hw1 = wTop * 0.5, hd1 = dTop * 0.5;
    var hy = h * 0.5;
    var us = uvScale || 0.5;
    var pos = [], uv = [], idx = [];

    /* Bottom (-Y) */
    pushQuad(pos, uv, idx, [-hw0, -hy, -hd0], [hw0, -hy, -hd0], [hw0, -hy, hd0], [-hw0, -hy, hd0], wBot * us, dBot * us);
    /* Top (+Y) */
    pushQuad(pos, uv, idx, [-hw1, hy, hd1], [hw1, hy, hd1], [hw1, hy, -hd1], [-hw1, hy, -hd1], wTop * us, dTop * us);
    /* Front (+Z) */
    pushQuad(pos, uv, idx, [-hw0, -hy, hd0], [hw0, -hy, hd0], [hw1, hy, hd1], [-hw1, hy, hd1], wBot * us, h * us);
    /* Back (-Z) */
    pushQuad(pos, uv, idx, [hw0, -hy, -hd0], [-hw0, -hy, -hd0], [-hw1, hy, -hd1], [hw1, hy, -hd1], wBot * us, h * us);
    /* Right (+X) */
    pushQuad(pos, uv, idx, [hw0, -hy, hd0], [hw0, -hy, -hd0], [hw1, hy, -hd1], [hw1, hy, hd1], dBot * us, h * us);
    /* Left (-X) */
    pushQuad(pos, uv, idx, [-hw0, -hy, -hd0], [-hw0, -hy, hd0], [-hw1, hy, hd1], [-hw1, hy, -hd1], dBot * us, h * us);

    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  /* Curved upturned-eave pagoda roof mesh (top shell, underside shell, fascia rim) */
  function curvedEaveRoofGeo(THREE, A, B, Hr, thick, flare) {
    var NX = 14, NZ = 14, FL = flare === undefined ? 0.34 : flare, e = 1e-3;
    function hAt(x, z) {
      var cx = Math.min(1, Math.abs(x) / A), cz = Math.min(1, Math.abs(z) / B);
      var t = Math.min(1, Math.max(cx, cz));
      var sm = Math.max(0, Math.min(1, (t - 0.65) / 0.35));
      sm = sm * sm * (3 - 2 * sm);
      return Hr * Math.pow(1 - t, 1.48) + FL * Hr * sm * (0.48 + 0.72 * Math.min(cx, cz));
    }
    var pos = [], nor = [], uv = [], idx = [];
    var N = new THREE.Vector3();
    var VPS = (NX + 1) * (NZ + 1);
    for (var k = 0; k < 2; k++) {
      for (var j = 0; j <= NZ; j++) {
        for (var i = 0; i <= NX; i++) {
          var x = -A + 2 * A * i / NX, z = -B + 2 * B * j / NZ;
          N.set(
            -(hAt(x + e, z) - hAt(x - e, z)) / (2 * e),
            1,
            -(hAt(x, z + e) - hAt(x, z - e)) / (2 * e)
          ).normalize();
          if (k) N.negate();
          pos.push(x, hAt(x, z) - (k ? thick : 0), z);
          nor.push(N.x, N.y, N.z);
          uv.push(i / NX, j / NZ);
        }
      }
      for (var jj = 0; jj < NZ; jj++) {
        for (var ii = 0; ii < NX; ii++) {
          var a = k * VPS + jj * (NX + 1) + ii, b = a + 1, c = a + NX + 2, d = a + NX + 1;
          if (k) idx.push(a, c, b, a, d, c);
          else idx.push(a, b, c, a, c, d);
        }
      }
    }
    var per = [];
    for (var pi0 = 0; pi0 <= NX; pi0++) per.push([pi0, 0]);
    for (var pj1 = 1; pj1 <= NZ; pj1++) per.push([NX, pj1]);
    for (var pi2 = NX - 1; pi2 >= 0; pi2--) per.push([pi2, NZ]);
    for (var pj3 = NZ - 1; pj3 >= 1; pj3--) per.push([0, pj3]);
    var base = pos.length / 3;
    for (var p = 0; p < per.length; p++) {
      var pr = per[p];
      var px = -A + 2 * A * pr[0] / NX, pz = -B + 2 * B * pr[1] / NZ;
      var nx = pr[0] === 0 ? -1 : (pr[0] === NX ? 1 : 0);
      var nz = pr[1] === 0 ? -1 : (pr[1] === NZ ? 1 : 0);
      var l = Math.hypot(nx, nz) || 1;
      var py = hAt(px, pz);
      pos.push(px, py, pz, px, py - thick, pz);
      nor.push(nx / l, 0, nz / l, nx / l, 0, nz / l);
      uv.push(p / per.length, 0, p / per.length, 1);
    }
    for (var q = 0; q < per.length; q++) {
      var qa = base + q * 2, qb = qa + 1;
      var qc = base + ((q + 1) % per.length) * 2, qd = qc + 1;
      idx.push(qa, qb, qd, qa, qd, qc);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }

  function addVColor(THREE, geo, r, g, b) {
    var cnt = geo.attributes.position.count;
    var arr = new Float32Array(cnt * 3);
    for (var i = 0; i < cnt; i++) {
      arr[i * 3] = r;
      arr[i * 3 + 1] = g;
      arr[i * 3 + 2] = b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return geo;
  }

  /* --------------------------------------------------------------------------
     Part 1: Grand Temple Staircase, Coping Cheek Walls & Giboshi Newel Posts
     -------------------------------------------------------------------------- */
  function buildStairs(THREE, parent, U, mats) {
    var STAIR = U.STAIR || { PODIUM: 7.0, STEPS: 40, Z0: -11.0, RUN: 0.55, W: 8.4 };
    var PODIUM = STAIR.PODIUM;
    var STEPS = STAIR.STEPS;
    var Z0 = STAIR.Z0;
    var RUN = STAIR.RUN;
    var W = STAIR.W;
    var stepH = PODIUM / STEPS;

    function stepAt(z) { return Math.max(0, (Z0 - z) / RUN - 0.5); }
    function cheekTop(z) { return (stepAt(z) + 1) * stepH + 0.45; }
    function cheekX(z) { return (W + (STEPS - stepAt(z)) * 0.052) / 2 + 0.45; }

    var rnd = U.rnd(9137);
    var treadGeos = [];
    var riserGeos = [];
    var mossGeos = [];
    var cheekGeos = [];

    /* 40 stepped treads with individual ashlar granite blocks + overhanging bullnose nosing lips */
    for (var i = 0; i < STEPS; i++) {
      var y = (i + 1) * stepH;
      var yPrev = i * stepH;
      var z = Z0 - (i + 0.5) * RUN;
      var zFront = z + RUN * 0.5;
      var w = W + (STEPS - i) * 0.052;
      var walkW = w - 0.14; /* leaves 7cm on each side for rain drainage channel */

      /* Dark damp mortar sub-bed under block joints */
      var bed = new THREE.BoxGeometry(walkW, stepH - 0.02, RUN + 0.04);
      bed.translate(0, y - (stepH + 0.02) * 0.5 - 0.008, z);
      riserGeos.push(bed);

      /* Recessed damp mortar riser face tucked 2.5cm behind the overhanging bullnose */
      var riser = new THREE.BoxGeometry(w + 0.04, stepH + 0.02, 0.08);
      riser.translate(0, yPrev + (stepH - 0.04) * 0.5, zFront - 0.042);
      riserGeos.push(riser);

      /* 5 (or 6 on lower wide steps) ashlar granite tread slabs with running-bond offset */
      var blocks = (i % 2 === 0) ? 5 : 6;
      var bw = walkW / blocks;
      for (var b = 0; b < blocks; b++) {
        var bx = -walkW * 0.5 + (b + 0.5) * bw;
        var slabW = bw - 0.014;
        var tone = 0.88 + rnd() * 0.24;
        /* Subtle central foot-traffic wear polish variation */
        var centerWear = Math.abs(bx) < 2.2 ? 0.96 : 1.04;
        var cr = tone * centerWear, cg = tone * centerWear * 1.02, cb = tone * centerWear * 1.05;

        var slab = taperedPrismGeo(THREE, slabW, RUN + 0.015, slabW - 0.012, RUN + 0.010, 0.052, 0.65);
        slab.translate(bx, y - 0.026, z - 0.0175);
        addVColor(THREE, slab, cr, cg, cb);
        treadGeos.push(slab);

        /* Overhanging chiseled bullnose lip protruding 3.8cm past riser face (flush seam, zero z-fighting) */
        var nose = taperedPrismGeo(THREE, slabW - 0.008, 0.030, slabW - 0.002, 0.048, 0.046, 0.8);
        nose.translate(bx, y - 0.023, zFront + 0.014);
        addVColor(THREE, nose, cr * 1.06, cg * 1.08, cb * 1.12);
        treadGeos.push(nose);

        /* Moss collecting along the foot of the riser, where the tread meets
           it — the only step surface the climbing camera actually sees */
        var mossRun = 3 + Math.round(rnd() * 2);
        for (var mj = 0; mj < mossRun; mj++) {
          var mjx = (rnd() - 0.5) * walkW * 0.94;
          var jointMoss = new THREE.IcosahedronGeometry(0.5, 1);
          jointMoss.scale(0.045 + rnd() * 0.065, 0.010 + rnd() * 0.014, 0.022 + rnd() * 0.014);
          jointMoss.translate(mjx, yPrev + 0.012 + rnd() * 0.008, zFront + 0.026);
          addVColor(THREE, jointMoss, 0.07 + rnd() * 0.04, 0.17 + rnd() * 0.08, 0.10 + rnd() * 0.03);
          mossGeos.push(jointMoss);
        }
      }

      /* Raised chiseled granite curb separating tread from rain drainage gutter + dark wet channel trough */
      for (var s = -1; s <= 1; s += 2) {
        var gutterX = s * (w * 0.5 - 0.005);
        var curbX = s * (w * 0.5 - 0.068);

        var curb = taperedPrismGeo(THREE, 0.052, RUN + 0.04, 0.040, RUN + 0.036, 0.022, 0.7);
        curb.translate(curbX, y + 0.006, z);
        addVColor(THREE, curb, 0.92, 0.96, 1.0);
        treadGeos.push(curb);

        var gutterFloor = new THREE.BoxGeometry(0.115, stepH + 0.02, RUN + 0.04);
        gutterFloor.translate(gutterX, y - stepH * 0.5 - 0.022, z);
        riserGeos.push(gutterFloor);

        /* Corner crevice moss clusters tucked where tread, riser & cheek gutter meet */
        var mw = 0.24 + rnd() * 0.16;
        var mh = 0.058 + rnd() * 0.032;
        var md = 0.13 + rnd() * 0.06;
        var mossWedge = new THREE.IcosahedronGeometry(0.5, 1);
        mossWedge.scale(mw, mh, md);
        mossWedge.translate(s * (w * 0.5 - 0.16), yPrev + mh * 0.34, zFront - 0.03);
        addVColor(THREE, mossWedge, 0.11 + rnd() * 0.05, 0.27 + rnd() * 0.10, 0.15 + rnd() * 0.05);
        mossGeos.push(mossWedge);

        /* Occasional crevice moss tucked beneath the bullnose overhang */
        if (rnd() > 0.42) {
          var cxOff = (rnd() - 0.5) * (walkW * 0.75);
          var mLip = new THREE.IcosahedronGeometry(0.5, 1);
          mLip.scale(0.18 + rnd() * 0.22, 0.036 + rnd() * 0.02, 0.08);
          mLip.translate(cxOff, yPrev + 0.016, zFront - 0.018);
          addVColor(THREE, mLip, 0.09, 0.23 + rnd() * 0.08, 0.13);
          mossGeos.push(mLip);
        }
      }
    }

    /* Stepped stone parapet cheek walls (20 terraces of 2 steps each) with chamfered coping stones */
    for (var p = 0; p < STEPS / 2; p++) {
      var i0 = p * 2;
      var i1 = i0 + 1;
      var zStart = Z0 - i0 * RUN + (p === 0 ? 0.08 : 0);
      var zEnd = Z0 - (i1 + 1) * RUN;
      var lenZ = zStart - zEnd;
      var zMid = (zStart + zEnd) * 0.5;
      var wMid = W + (STEPS - (i0 + 0.5)) * 0.052;
      var wallTop = (i1 + 1) * stepH + 0.34;
      var wallBot = -0.18;
      var wallH = wallTop - wallBot;

      for (var s2 = -1; s2 <= 1; s2 += 2) {
        var cx = s2 * (wMid * 0.5 + 0.45);

        /* Lower battered masonry footing (ashlar retaining wall down to courtyard/berm) */
        var lowerH = Math.max(0.45, wallH * 0.48);
        var lowerWall = taperedPrismGeo(THREE, 0.94, lenZ + 0.04, 0.80, lenZ + 0.02, lowerH, 0.36);
        lowerWall.translate(cx + s2 * 0.04, wallBot + lowerH * 0.5, zMid);
        cheekGeos.push(lowerWall);

        /* Upper parapet wall core */
        var upperH = wallH - lowerH + 0.05;
        var upperWall = taperedPrismGeo(THREE, 0.80, lenZ + 0.03, 0.76, lenZ + 0.02, upperH, 0.42);
        upperWall.translate(cx, wallBot + lowerH + upperH * 0.5 - 0.03, zMid);
        cheekGeos.push(upperWall);

        /* Chamfered overhanging granite coping cap stone */
        var coping = taperedPrismGeo(THREE, 0.88, lenZ + 0.06, 0.72, lenZ + 0.01, 0.11, 0.5);
        coping.translate(cx, wallTop + 0.04, zMid);
        cheekGeos.push(coping);
      }
    }

    /* Dedicated carved stone pedestals on cheek walls for stair Toro lanterns (z=-14.4, -23.5) */
    [-14.4, -23.5].forEach(function (lz, idx) {
      var sc = idx === 0 ? 0.90 : 0.95;
      var topY = cheekTop(lz);
      var lxAbs = cheekX(lz);
      var pedH = 0.65;
      for (var s3 = -1; s3 <= 1; s3 += 2) {
        var ped = taperedPrismGeo(THREE, 1.02 * sc, 1.02 * sc, 0.94 * sc, 0.94 * sc, pedH, 0.5);
        ped.translate(s3 * lxAbs, topY - pedH * 0.5 - 0.05, lz);
        cheekGeos.push(ped);

        var cap = taperedPrismGeo(THREE, 1.08 * sc, 1.08 * sc, 1.02 * sc, 1.02 * sc, 0.08, 0.6);
        cap.translate(s3 * lxAbs, topY - 0.04, lz);
        cheekGeos.push(cap);
      }
    });

    /* Newel post stone piers + vermilion-lacquer & burnished brass giboshi cap posts at foot, mid, summit */
    var newelZ = [-11.0, -22.0, -33.0];
    var newelMats = [];
    for (var ni = 0; ni < newelZ.length; ni++) {
      var nz = newelZ[ni];
      var nTop = (ni === 2) ? (PODIUM + 0.45) : cheekTop(nz);
      var nX = cheekX(nz);
      var pierBot = (ni === 2) ? (PODIUM - 0.40) : -0.18;
      var pierH = Math.max(0.5, nTop - pierBot);

      for (var s4 = -1; s4 <= 1; s4 += 2) {
        var px = s4 * nX;
        var pier = taperedPrismGeo(THREE, 0.92, 0.92, 0.84, 0.84, pierH, 0.45);
        pier.translate(px, pierBot + pierH * 0.5 - 0.06, nz);
        cheekGeos.push(pier);

        var nCap = taperedPrismGeo(THREE, 0.96, 0.96, 0.90, 0.90, 0.09, 0.55);
        nCap.translate(px, nTop - 0.045, nz);
        cheekGeos.push(nCap);

        var pad = taperedPrismGeo(THREE, 0.46, 0.46, 0.40, 0.40, 0.08, 0.7);
        pad.translate(px, nTop + 0.04, nz);
        cheekGeos.push(pad);

        ensureScratch(THREE);
        _p.set(px, nTop + 0.08, nz);
        _e.set(0, 0, 0);
        _q.setFromEuler(_e);
        _sc.set(1, 1, 1);
        _m4.compose(_p, _q, _sc);
        newelMats.push(_m4.clone());
      }
    }

    var treadMesh = new THREE.Mesh(U.merge(THREE, treadGeos), mats.tread);
    treadMesh.castShadow = true;
    treadMesh.receiveShadow = true;
    parent.add(treadMesh);

    var riserMesh = new THREE.Mesh(U.merge(THREE, riserGeos), mats.riser);
    riserMesh.castShadow = true;
    riserMesh.receiveShadow = true;
    parent.add(riserMesh);

    var mossMesh = new THREE.Mesh(U.merge(THREE, mossGeos), mats.moss);
    mossMesh.castShadow = false;
    mossMesh.receiveShadow = true;
    parent.add(mossMesh);

    var cheekMesh = new THREE.Mesh(U.merge(THREE, cheekGeos), mats.cheek);
    cheekMesh.castShadow = true;
    cheekMesh.receiveShadow = true;
    parent.add(cheekMesh);

    /* Instanced vermilion-lacquer newel shafts + burnished brass shoes & giboshi caps */
    var shaftGeo = new THREE.CylinderGeometry(0.114, 0.132, 0.88, 14);
    shaftGeo.translate(0, 0.54, 0);
    var shaftInst = new THREE.InstancedMesh(shaftGeo, mats.vermilion, newelMats.length);
    shaftInst.castShadow = true;
    shaftInst.receiveShadow = true;
    shaftInst.frustumCulled = false;

    /* Giboshi onion dome + brass base shoe merged into one brass geometry */
    var shoeGeo = new THREE.CylinderGeometry(0.136, 0.152, 0.14, 14);
    shoeGeo.translate(0, 0.07, 0);
    var neckBandGeo = new THREE.CylinderGeometry(0.128, 0.128, 0.055, 14);
    neckBandGeo.translate(0, 0.99, 0);

    var gibPts = [
      new THREE.Vector2(0.001, 1.015),
      new THREE.Vector2(0.142, 1.015),
      new THREE.Vector2(0.146, 1.045),
      new THREE.Vector2(0.088, 1.075),
      new THREE.Vector2(0.084, 1.115),
      new THREE.Vector2(0.142, 1.175),
      new THREE.Vector2(0.150, 1.235),
      new THREE.Vector2(0.120, 1.300),
      new THREE.Vector2(0.058, 1.365),
      new THREE.Vector2(0.016, 1.420),
      new THREE.Vector2(0.002, 1.455)
    ];
    var gibGeo = new THREE.LatheGeometry(gibPts, 16);
    var brassGeo = U.merge(THREE, [shoeGeo, neckBandGeo, gibGeo]);
    var brassInst = new THREE.InstancedMesh(brassGeo, mats.brass, newelMats.length);
    brassInst.castShadow = true;
    brassInst.receiveShadow = true;
    brassInst.frustumCulled = false;

    for (var nm = 0; nm < newelMats.length; nm++) {
      shaftInst.setMatrixAt(nm, newelMats[nm]);
      brassInst.setMatrixAt(nm, newelMats[nm]);
    }
    shaftInst.instanceMatrix.needsUpdate = true;
    brassInst.instanceMatrix.needsUpdate = true;
    parent.add(shaftInst);
    parent.add(brassInst);

    return { stepAt: stepAt, cheekTop: cheekTop, cheekX: cheekX };
  }

  /* --------------------------------------------------------------------------
     Part 2A: Ornate Carved Granite Toro Lanterns (matching WORLD.lanterns)
     -------------------------------------------------------------------------- */
  function buildToroGeos(THREE, U) {
    var stone = [];
    var frame = [];
    var panes = [];

    /* Kiso (stepped hexagonal plinth) */
    var kiso0 = new THREE.CylinderGeometry(0.47, 0.53, 0.14, 6);
    kiso0.translate(0, 0.07, 0);
    stone.push(kiso0);
    var kiso1 = new THREE.CylinderGeometry(0.24, 0.43, 0.14, 6);
    kiso1.translate(0, 0.21, 0);
    stone.push(kiso1);

    /* Sao (fluted hexagonal column + decorative waist ring) */
    var sao = new THREE.CylinderGeometry(0.148, 0.175, 0.98, 10);
    sao.translate(0, 0.77, 0);
    stone.push(sao);
    var waist = new THREE.CylinderGeometry(0.205, 0.205, 0.08, 10);
    waist.translate(0, 0.76, 0);
    stone.push(waist);
    var neck = new THREE.CylinderGeometry(0.195, 0.175, 0.06, 10);
    neck.translate(0, 1.23, 0);
    stone.push(neck);

    /* Chudai (flared hexagonal lotus platform) */
    var chudai0 = new THREE.CylinderGeometry(0.42, 0.22, 0.10, 6);
    chudai0.translate(0, 1.31, 0);
    stone.push(chudai0);
    var chudai1 = new THREE.CylinderGeometry(0.44, 0.44, 0.06, 6);
    chudai1.translate(0, 1.39, 0);
    stone.push(chudai1);

    /* Hibukuro lintels (centered around y = 1.66) + dark corner pillars */
    var botLintel = new THREE.BoxGeometry(0.50, 0.06, 0.50);
    botLintel.translate(0, 1.45, 0);
    stone.push(botLintel);
    var topLintel = new THREE.BoxGeometry(0.52, 0.06, 0.52);
    topLintel.translate(0, 1.87, 0);
    stone.push(topLintel);

    for (var cx = -1; cx <= 1; cx += 2) {
      for (var cz = -1; cz <= 1; cz += 2) {
        var pil = new THREE.BoxGeometry(0.068, 0.36, 0.068);
        pil.translate(cx * 0.205, 1.66, cz * 0.205);
        frame.push(pil);
      }
    }

    /* 4 recessed glowing lattice shoji panes at y = 1.66 */
    var paneSpecs = [
      [0, 1.66, 0.205, 0],
      [0, 1.66, -0.205, Math.PI],
      [0.205, 1.66, 0, Math.PI * 0.5],
      [-0.205, 1.66, 0, -Math.PI * 0.5]
    ];
    for (var pi = 0; pi < paneSpecs.length; pi++) {
      var ps = paneSpecs[pi];
      var pg = new THREE.PlaneGeometry(0.34, 0.34);
      if (ps[3]) pg.rotateY(ps[3]);
      pg.translate(ps[0], ps[1], ps[2]);
      panes.push(pg);
    }

    /* Kasa (flared pagoda canopy + upturned corner warabite scrolls) */
    var kasa = curvedEaveRoofGeo(THREE, 0.56, 0.56, 0.38, 0.085, 0.34);
    kasa.rotateY(Math.PI * 0.25);
    kasa.translate(0, 1.86, 0);
    stone.push(kasa);

    for (var wi = 0; wi < 4; wi++) {
      var wa = wi * Math.PI * 0.5;
      var wx = Math.cos(wa) * 0.76, wz = Math.sin(wa) * 0.76;
      var scroll = new THREE.CylinderGeometry(0.042, 0.055, 0.085, 8);
      scroll.rotateZ(Math.PI * 0.5);
      scroll.rotateY(-wa);
      scroll.translate(wx, 2.02, wz);
      stone.push(scroll);
    }

    /* Hoju (lotus cap finial) */
    var hojuPts = [
      new THREE.Vector2(0.001, 2.24),
      new THREE.Vector2(0.155, 2.24),
      new THREE.Vector2(0.125, 2.29),
      new THREE.Vector2(0.072, 2.31),
      new THREE.Vector2(0.105, 2.38),
      new THREE.Vector2(0.075, 2.45),
      new THREE.Vector2(0.015, 2.52),
      new THREE.Vector2(0.002, 2.55)
    ];
    var hoju = new THREE.LatheGeometry(hojuPts, 12);
    stone.push(hoju);

    return {
      stoneGeo: U.merge(THREE, stone),
      frameGeo: U.merge(THREE, frame),
      paneGeo: U.merge(THREE, panes)
    };
  }

  /* --------------------------------------------------------------------------
     Part 2B: Tall Sculpted Dark-Timber & Aged-Copper Shrine Street Lamps
     -------------------------------------------------------------------------- */
  function buildStreetLampGeos(THREE, U) {
    var plinth = [];
    var timber = [];
    var copper = [];
    var brass = [];
    var panes = [];

    /* 1. Chamfered two-tier stone plinth */
    var pl0 = taperedPrismGeo(THREE, 0.58, 0.58, 0.52, 0.52, 0.18, 0.7);
    pl0.translate(0, 0.07, 0);
    plinth.push(pl0);
    var pl1 = taperedPrismGeo(THREE, 0.46, 0.46, 0.34, 0.34, 0.22, 0.7);
    pl1.translate(0, 0.27, 0);
    plinth.push(pl1);

    /* Brass foot collar */
    var shoe = taperedPrismGeo(THREE, 0.26, 0.26, 0.22, 0.22, 0.08, 1.0);
    shoe.translate(0, 0.41, 0);
    brass.push(shoe);

    /* 2. Tall dark-timber square post, tenon cross-braces, michishirube tablet & bracket cradle */
    var post = taperedPrismGeo(THREE, 0.165, 0.165, 0.145, 0.145, 1.84, 0.5);
    post.translate(0, 1.34, 0);
    timber.push(post);

    /* Mid-post cross-tie & upper capital bracket */
    var tie1 = new THREE.BoxGeometry(0.42, 0.075, 0.11);
    tie1.translate(0, 1.32, 0);
    timber.push(tie1);
    var tie2 = new THREE.BoxGeometry(0.11, 0.075, 0.36);
    tie2.translate(0, 2.08, 0);
    timber.push(tie2);

    /* Vertical Michishirube guide plaque on walkway-facing face (+X in local frame) */
    var plaque = new THREE.BoxGeometry(0.04, 0.58, 0.13);
    plaque.translate(0.095, 1.56, 0);
    timber.push(plaque);
    var plaqueCap = new THREE.BoxGeometry(0.05, 0.04, 0.15);
    plaqueCap.translate(0.095, 1.86, 0);
    brass.push(plaqueCap);

    /* Flared lantern deck + bracket blocks */
    var masu = taperedPrismGeo(THREE, 0.24, 0.24, 0.42, 0.42, 0.10, 0.7);
    masu.translate(0, 2.22, 0);
    timber.push(masu);
    var deck = taperedPrismGeo(THREE, 0.54, 0.54, 0.50, 0.50, 0.06, 0.7);
    deck.translate(0, 2.29, 0);
    timber.push(deck);

    /* 3. Lattice Shoji chamber (y = 2.32..2.80, centered at y = 2.56) */
    for (var cx = -1; cx <= 1; cx += 2) {
      for (var cz = -1; cz <= 1; cz += 2) {
        var corner = new THREE.BoxGeometry(0.055, 0.48, 0.055);
        corner.translate(cx * 0.195, 2.56, cz * 0.195);
        timber.push(corner);
      }
    }
    var topFrame = taperedPrismGeo(THREE, 0.48, 0.48, 0.52, 0.52, 0.06, 0.7);
    topFrame.translate(0, 2.81, 0);
    timber.push(topFrame);

    /* Under-eave diagonal timber rafters */
    for (var rx = -1; rx <= 1; rx += 2) {
      var rBeam = new THREE.BoxGeometry(0.84, 0.04, 0.045);
      rBeam.translate(0, 2.84, rx * 0.18);
      timber.push(rBeam);
      var rBeamZ = new THREE.BoxGeometry(0.045, 0.04, 0.84);
      rBeamZ.translate(rx * 0.18, 2.84, 0);
      timber.push(rBeamZ);
    }

    var lPanes = [
      [0, 2.56, 0.195, 0],
      [0, 2.56, -0.195, Math.PI],
      [0.195, 2.56, 0, Math.PI * 0.5],
      [-0.195, 2.56, 0, -Math.PI * 0.5]
    ];
    for (var lpi = 0; lpi < lPanes.length; lpi++) {
      var lp = lPanes[lpi];
      var pg = new THREE.PlaneGeometry(0.35, 0.43);
      if (lp[3]) pg.rotateY(lp[3]);
      pg.translate(lp[0], lp[1], lp[2]);
      panes.push(pg);
    }

    /* 4. Curved upturned aged-copper roof */
    var roof = curvedEaveRoofGeo(THREE, 0.58, 0.58, 0.36, 0.055, 0.38);
    roof.translate(0, 2.85, 0);
    copper.push(roof);

    /* Copper eave corner hip ribs */
    for (var ri = 0; ri < 4; ri++) {
      var ang = ri * Math.PI * 0.5 + Math.PI * 0.25;
      var rib = new THREE.BoxGeometry(0.036, 0.04, 0.72);
      rib.rotateX(0.38);
      rib.rotateY(ang);
      rib.translate(Math.sin(ang) * 0.34, 3.03, Math.cos(ang) * 0.34);
      copper.push(rib);
    }

    /* 5. Burnished brass ridge cap & lotus-bud hoju finial */
    var roban = taperedPrismGeo(THREE, 0.22, 0.22, 0.18, 0.18, 0.06, 1.0);
    roban.translate(0, 3.19, 0);
    brass.push(roban);

    var spirePts = [
      new THREE.Vector2(0.001, 3.22),
      new THREE.Vector2(0.095, 3.22),
      new THREE.Vector2(0.062, 3.26),
      new THREE.Vector2(0.088, 3.31),
      new THREE.Vector2(0.060, 3.37),
      new THREE.Vector2(0.012, 3.43),
      new THREE.Vector2(0.002, 3.46)
    ];
    brass.push(new THREE.LatheGeometry(spirePts, 12));

    /* Brass hooks under opposing eaves where swaying bells hang */
    for (var s = -1; s <= 1; s += 2) {
      var hook = new THREE.BoxGeometry(0.025, 0.07, 0.025);
      hook.translate(s * 0.43, 2.81, 0);
      brass.push(hook);
    }

    /* 6. Separate hanging bell geometry (origin at top hang pivot y=0, hanging down to -0.16) */
    var bellPts = [
      new THREE.Vector2(0.004, 0.00),
      new THREE.Vector2(0.006, -0.04),
      new THREE.Vector2(0.022, -0.055),
      new THREE.Vector2(0.038, -0.095),
      new THREE.Vector2(0.046, -0.135),
      new THREE.Vector2(0.036, -0.138),
      new THREE.Vector2(0.014, -0.125),
      new THREE.Vector2(0.014, -0.155),
      new THREE.Vector2(0.002, -0.162)
    ];
    var bellGeo = new THREE.LatheGeometry(bellPts, 10);

    return {
      plinthGeo: U.merge(THREE, plinth),
      timberGeo: U.merge(THREE, timber),
      copperGeo: U.merge(THREE, copper),
      brassGeo: U.merge(THREE, brass),
      paneGeo: U.merge(THREE, panes),
      bellGeo: bellGeo
    };
  }

  /* --------------------------------------------------------------------------
     Public API: WalkEnv.buildStairsAndLights(THREE, parent, ctx)
     -------------------------------------------------------------------------- */
  function buildStairsAndLights(THREE, parent, ctx) {
    if (!THREE || !parent || !W.utils) return null;
    ensureScratch(THREE);

    var U = W.utils;
    var c = ctx || {};
    var K = c.K || (typeof window !== 'undefined' ? window.__kage : null) || {};
    var G = c.G || {};
    var renderer = c.renderer || (K && K.renderer) || null;
    var cam = c.camera || (K && K.camera) || null;

    G.treeColliders = G.treeColliders || [];
    G.extraColliders = G.extraColliders || [];

    /* Procedural texture maps */
    var graniteT = makeAshlarGraniteTex(U);
    var monolithT = makeMonolithGraniteTex(U);
    var riserT = makeMortarRiserTex(U);
    var vermT = makeVermilionLacquerTex(U);
    var timberT = makeCharredTimberTex(U);
    var copperT = makeAgedCopperTex(U);
    var shojiCvs = makeShojiPaneTex(U);
    var poolCvs = makeLightPoolTex(U);

    /* Shared texture uploads */
    var graniteMap = U.tex(THREE, graniteT.map, [1, 1], true, renderer);
    var graniteNorm = U.tex(THREE, graniteT.normal, [1, 1], false, renderer);
    var graniteRough = U.tex(THREE, graniteT.rough, [1, 1], false, renderer);

    /* Shared PBR Materials (all color maps sRGB, normal/roughness maps linear) */
    var treadMat = new THREE.MeshStandardMaterial({
      map: graniteMap,
      normalMap: graniteNorm,
      roughnessMap: graniteRough,
      normalScale: new THREE.Vector2(1.05, 1.05),
      color: 0x9aa9b2,
      roughness: 0.78,
      metalness: 0.04,
      vertexColors: true
    });

    var cheekMat = new THREE.MeshStandardMaterial({
      map: graniteMap,
      normalMap: graniteNorm,
      roughnessMap: graniteRough,
      normalScale: new THREE.Vector2(1.10, 1.10),
      color: 0x8d9ca6,
      roughness: 0.84,
      metalness: 0.03
    });

    var monolithMat = new THREE.MeshStandardMaterial({
      map: U.tex(THREE, monolithT.map, [1, 1], true, renderer),
      normalMap: U.tex(THREE, monolithT.normal, [1, 1], false, renderer),
      roughnessMap: U.tex(THREE, monolithT.rough, [1, 1], false, renderer),
      normalScale: new THREE.Vector2(1.20, 1.20),
      color: 0x96a4a8,
      roughness: 0.82,
      metalness: 0.02
    });

    var riserMat = new THREE.MeshStandardMaterial({
      map: U.tex(THREE, riserT.map, [2, 1], true, renderer),
      normalMap: U.tex(THREE, riserT.normal, [2, 1], false, renderer),
      roughnessMap: U.tex(THREE, riserT.rough, [2, 1], false, renderer),
      normalScale: new THREE.Vector2(0.95, 0.95),
      color: 0x76848c,
      roughness: 0.88,
      metalness: 0.02
    });

    var mossMat = new THREE.MeshStandardMaterial({
      normalMap: graniteNorm,
      normalScale: new THREE.Vector2(0.65, 0.65),
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0.0,
      vertexColors: true
    });

    var vermilionMat = new THREE.MeshStandardMaterial({
      map: U.tex(THREE, vermT.map, [2, 2], true, renderer),
      normalMap: U.tex(THREE, vermT.normal, [2, 2], false, renderer),
      roughnessMap: U.tex(THREE, vermT.rough, [2, 2], false, renderer),
      normalScale: new THREE.Vector2(0.75, 0.75),
      color: hdrColor(THREE, 1.55, 0.92, 0.86),
      roughness: 0.56,
      metalness: 0.05
    });

    var brassMat = new THREE.MeshStandardMaterial({
      color: 0xc29342,
      roughness: 0.28,
      metalness: 0.86
    });

    var timberMat = new THREE.MeshStandardMaterial({
      map: U.tex(THREE, timberT.map, [1, 2], true, renderer),
      normalMap: U.tex(THREE, timberT.normal, [1, 2], false, renderer),
      roughnessMap: U.tex(THREE, timberT.rough, [1, 2], false, renderer),
      normalScale: new THREE.Vector2(0.9, 0.9),
      color: 0x9b867d,
      roughness: 0.80,
      metalness: 0.04
    });

    var copperMat = new THREE.MeshStandardMaterial({
      map: U.tex(THREE, copperT.map, [1, 1], true, renderer),
      normalMap: U.tex(THREE, copperT.normal, [1, 1], false, renderer),
      roughnessMap: U.tex(THREE, copperT.rough, [1, 1], false, renderer),
      normalScale: new THREE.Vector2(0.85, 0.85),
      color: 0x9eb8ae,
      roughness: 0.66,
      metalness: 0.48
    });

    /* Warm HDR shoji lattice pane material (bloom-friendly, no PointLight needed) */
    var shojiMat = new THREE.MeshBasicMaterial({
      map: U.tex(THREE, shojiCvs, null, true, renderer),
      color: hdrColor(THREE, 1.95, 0.62, 0.20),
      fog: true,
      toneMapped: false
    });

    /* 1. Build detailed staircase + giboshi newels */
    var stairInfo = buildStairs(THREE, parent, U, {
      tread: treadMat,
      cheek: cheekMat,
      riser: riserMat,
      moss: mossMat,
      vermilion: vermilionMat,
      brass: brassMat
    });

    /* 2A. Build 6 ornate carved granite Toro lanterns matching WORLD.lanterns coordinates */
    var toroCoords = [
      { x: 7.4, y: U.envTerrainY(7.4, -7.0), z: -7.0, sc: 1.15, ry: -0.32, isGround: true },
      { x: -7.6, y: U.envTerrainY(-7.6, -5.2), z: -5.2, sc: 1.00, ry: 0.28, isGround: true },
      { x: stairInfo.cheekX(-14.4), y: stairInfo.cheekTop(-14.4), z: -14.4, sc: 0.90, ry: 0, isGround: false },
      { x: -stairInfo.cheekX(-14.4), y: stairInfo.cheekTop(-14.4), z: -14.4, sc: 0.90, ry: 0, isGround: false },
      { x: stairInfo.cheekX(-23.5), y: stairInfo.cheekTop(-23.5), z: -23.5, sc: 0.95, ry: 0, isGround: false },
      { x: -stairInfo.cheekX(-23.5), y: stairInfo.cheekTop(-23.5), z: -23.5, sc: 0.95, ry: 0, isGround: false }
    ];

    var toroGeos = buildToroGeos(THREE, U);
    var toroStoneInst = new THREE.InstancedMesh(toroGeos.stoneGeo, monolithMat, toroCoords.length);
    var toroFrameInst = new THREE.InstancedMesh(toroGeos.frameGeo, timberMat, toroCoords.length);
    var toroPaneInst = new THREE.InstancedMesh(toroGeos.paneGeo, shojiMat, toroCoords.length);

    toroStoneInst.castShadow = true; toroStoneInst.receiveShadow = true; toroStoneInst.frustumCulled = false;
    toroFrameInst.castShadow = true; toroFrameInst.receiveShadow = true; toroFrameInst.frustumCulled = false;
    toroPaneInst.castShadow = false; toroPaneInst.receiveShadow = false; toroPaneInst.frustumCulled = false;

    for (var ti = 0; ti < toroCoords.length; ti++) {
      var tc = toroCoords[ti];
      _p.set(tc.x, tc.y, tc.z);
      _e.set(0, tc.ry, 0);
      _q.setFromEuler(_e);
      _sc.setScalar(tc.sc);
      _m4.compose(_p, _q, _sc);
      toroStoneInst.setMatrixAt(ti, _m4);
      toroFrameInst.setMatrixAt(ti, _m4);
      toroPaneInst.setMatrixAt(ti, _m4);
    }
    toroStoneInst.instanceMatrix.needsUpdate = true;
    toroFrameInst.instanceMatrix.needsUpdate = true;
    toroPaneInst.instanceMatrix.needsUpdate = true;
    parent.add(toroStoneInst);
    parent.add(toroFrameInst);
    parent.add(toroPaneInst);

    /* 2B. Build 6 tall sculpted dark-timber & aged-copper Michishirube street lamps */
    var lampSpots = [
      [-2.95, 10.2], [2.95, 10.2],
      [-2.95, 3.2],  [2.95, 3.2],
      [-2.95, -3.8], [2.95, -3.8]
    ];
    var lampCoords = [];
    for (var li = 0; li < lampSpots.length; li++) {
      var lx = lampSpots[li][0], lz = lampSpots[li][1];
      var ly = U.envTerrainY(lx, lz);
      /* Face walkway-inward plaques toward path center */
      lampCoords.push({ x: lx, y: ly, z: lz, ry: lx < 0 ? 0 : Math.PI });
      /* Register lamp colliders well outside walkable center path |x| < 2.5 */
      var colEntry = { x: lx, z: lz, r: 0.44 };
      G.treeColliders.push(colEntry);
      G.extraColliders.push(colEntry);
    }

    var lampGeos = buildStreetLampGeos(THREE, U);
    var lampPlinthInst = new THREE.InstancedMesh(lampGeos.plinthGeo, monolithMat, lampCoords.length);
    var lampTimberInst = new THREE.InstancedMesh(lampGeos.timberGeo, timberMat, lampCoords.length);
    var lampCopperInst = new THREE.InstancedMesh(lampGeos.copperGeo, copperMat, lampCoords.length);
    var lampBrassInst = new THREE.InstancedMesh(lampGeos.brassGeo, brassMat, lampCoords.length);
    var lampPaneInst = new THREE.InstancedMesh(lampGeos.paneGeo, shojiMat, lampCoords.length);

    [lampPlinthInst, lampTimberInst, lampCopperInst, lampBrassInst].forEach(function (im) {
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = false;
    });
    lampPaneInst.castShadow = false;
    lampPaneInst.receiveShadow = false;
    lampPaneInst.frustumCulled = false;

    var bellData = [];
    for (var lci = 0; lci < lampCoords.length; lci++) {
      var lc = lampCoords[lci];
      _p.set(lc.x, lc.y, lc.z);
      _e.set(0, lc.ry, 0);
      _q.setFromEuler(_e);
      _sc.set(1, 1, 1);
      _m4.compose(_p, _q, _sc);
      lampPlinthInst.setMatrixAt(lci, _m4);
      lampTimberInst.setMatrixAt(lci, _m4);
      lampCopperInst.setMatrixAt(lci, _m4);
      lampBrassInst.setMatrixAt(lci, _m4);
      lampPaneInst.setMatrixAt(lci, _m4);

      /* Two hanging bells suspended from opposing eave hooks */
      for (var bs = -1; bs <= 1; bs += 2) {
        var bx = lc.x + (lc.ry === 0 ? 1 : -1) * (bs * 0.43);
        bellData.push({
          x: bx,
          y: lc.y + 2.78,
          z: lc.z,
          ph: lci * 1.37 + bs * 0.85,
          sp: 1.35 + (lci % 3) * 0.18
        });
      }
    }
    lampPlinthInst.instanceMatrix.needsUpdate = true;
    lampTimberInst.instanceMatrix.needsUpdate = true;
    lampCopperInst.instanceMatrix.needsUpdate = true;
    lampBrassInst.instanceMatrix.needsUpdate = true;
    lampPaneInst.instanceMatrix.needsUpdate = true;
    parent.add(lampPlinthInst);
    parent.add(lampTimberInst);
    parent.add(lampCopperInst);
    parent.add(lampBrassInst);
    parent.add(lampPaneInst);

    /* Swaying brass shrine bells (12 instances) */
    var bellInst = new THREE.InstancedMesh(lampGeos.bellGeo, brassMat, bellData.length);
    bellInst.castShadow = false;
    bellInst.receiveShadow = true;
    bellInst.frustumCulled = false;
    for (var bi = 0; bi < bellData.length; bi++) {
      _p.set(bellData[bi].x, bellData[bi].y, bellData[bi].z);
      _e.set(0, 0, 0);
      _q.setFromEuler(_e);
      _sc.set(1, 1, 1);
      _m4.compose(_p, _q, _sc);
      bellInst.setMatrixAt(bi, _m4);
    }
    bellInst.instanceMatrix.needsUpdate = true;
    parent.add(bellInst);

    /* 3. Flickering flame cores, additive halo glow billboards, & ground light-pool rings */
    var flameSources = [];
    for (var tfi = 0; tfi < toroCoords.length; tfi++) {
      var tf = toroCoords[tfi];
      flameSources.push({
        x: tf.x, y: tf.y + 1.66 * tf.sc, z: tf.z,
        flameScale: 1.0 * tf.sc,
        haloSize: 2.85 * tf.sc,
        ph: tfi * 1.93,
        rBase: 1.35, gBase: 0.42, bBase: 0.14
      });
    }
    for (var lfi = 0; lfi < lampCoords.length; lfi++) {
      var lf = lampCoords[lfi];
      flameSources.push({
        x: lf.x, y: lf.y + 2.53, z: lf.z,
        flameScale: 1.05,
        haloSize: 2.55,
        ph: 11.4 + lfi * 1.61,
        rBase: 1.45, gBase: 0.54, bBase: 0.18
      });
    }

    var flameGeo = new THREE.OctahedronGeometry(0.068, 1);
    flameGeo.scale(0.85, 1.85, 0.85);
    var flameMat = new THREE.MeshBasicMaterial({
      color: hdrColor(THREE, 2.5, 1.25, 0.36),
      fog: false,
      toneMapped: false
    });
    var flameInst = new THREE.InstancedMesh(flameGeo, flameMat, flameSources.length);
    flameInst.frustumCulled = false;

    var haloTex = U.glowTex(THREE);
    var haloMat = new THREE.MeshBasicMaterial({
      map: haloTex,
      color: 0xffffff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      opacity: 0.56
    });
    var haloInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), haloMat, flameSources.length);
    haloInst.renderOrder = 3;
    haloInst.frustumCulled = false;

    if (cam) _qBase.copy(cam.quaternion);
    else _qBase.identity();

    for (var fi = 0; fi < flameSources.length; fi++) {
      var fs = flameSources[fi];
      _p.set(fs.x, fs.y, fs.z);
      _e.set(0, 0, 0);
      _q.setFromEuler(_e);
      _sc.setScalar(fs.flameScale);
      _m4.compose(_p, _q, _sc);
      flameInst.setMatrixAt(fi, _m4);

      _sc.setScalar(fs.haloSize);
      _m4.compose(_p, _qBase, _sc);
      haloInst.setMatrixAt(fi, _m4);
      _col.setRGB(fs.rBase, fs.gBase, fs.bBase);
      haloInst.setColorAt(fi, _col);
    }
    flameInst.instanceMatrix.needsUpdate = true;
    haloInst.instanceMatrix.needsUpdate = true;
    if (haloInst.instanceColor) haloInst.instanceColor.needsUpdate = true;
    parent.add(flameInst);
    parent.add(haloInst);

    /* Subtle warm reflective ground light-pool rings under courtyard lamps & courtyard Toro lanterns */
    var poolSources = [];
    for (var pti = 0; pti < 2; pti++) {
      var pt = toroCoords[pti];
      poolSources.push({ x: pt.x, y: pt.y + 0.015, z: pt.z, size: 4.8 * pt.sc, srcIdx: pti });
    }
    for (var pli = 0; pli < lampCoords.length; pli++) {
      var pl = lampCoords[pli];
      poolSources.push({ x: pl.x, y: pl.y + 0.015, z: pl.z, size: 4.3, srcIdx: toroCoords.length + pli });
    }

    var poolGeo = new THREE.PlaneGeometry(1, 1);
    poolGeo.rotateX(-Math.PI * 0.5);
    var poolMat = new THREE.MeshBasicMaterial({
      map: U.tex(THREE, poolCvs, null, true, renderer),
      color: 0xffffff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      fog: true,
      opacity: 0.44
    });
    var poolInst = new THREE.InstancedMesh(poolGeo, poolMat, poolSources.length);
    poolInst.renderOrder = 1;
    poolInst.frustumCulled = false;

    for (var pi2 = 0; pi2 < poolSources.length; pi2++) {
      var ps2 = poolSources[pi2];
      _p.set(ps2.x, ps2.y, ps2.z);
      _q.identity();
      _sc.set(ps2.size, 1, ps2.size);
      _m4.compose(_p, _q, _sc);
      poolInst.setMatrixAt(pi2, _m4);
      _col.setRGB(1.0, 0.58, 0.24);
      poolInst.setColorAt(pi2, _col);
    }
    poolInst.instanceMatrix.needsUpdate = true;
    if (poolInst.instanceColor) poolInst.instanceColor.needsUpdate = true;
    parent.add(poolInst);

    _state = {
      cam: cam,
      bellInst: bellInst,
      bellData: bellData,
      flameInst: flameInst,
      haloInst: haloInst,
      flameSources: flameSources,
      poolInst: poolInst,
      poolSources: poolSources
    };

    return _state;
  }

  /* --------------------------------------------------------------------------
     Public API: WalkEnv.updateStairsLights(t, simDt, REDUCE)
     Zero per-frame JS allocations.
     -------------------------------------------------------------------------- */
  function updateStairsLights(t, simDt, REDUCE) {
    if (!_state) return;

    var cam = _state.cam || (typeof window !== 'undefined' && window.__kage && window.__kage.camera) || null;
    if (cam) _state.cam = cam;

    var time = typeof t === 'number' ? t : 0;
    var reduce = !!REDUCE;

    /* Update swaying brass bells */
    if (!reduce && _state.bellInst) {
      var bells = _state.bellData;
      for (var bi = 0; bi < bells.length; bi++) {
        var b = bells[bi];
        var swayX = Math.sin(time * b.sp + b.ph) * 0.075 + Math.sin(time * 2.7 + b.ph * 1.4) * 0.025;
        var swayZ = Math.cos(time * b.sp * 0.85 + b.ph) * 0.065;
        _p.set(b.x, b.y, b.z);
        _e.set(swayX, 0, swayZ);
        _q.setFromEuler(_e);
        _sc.set(1, 1, 1);
        _m4.compose(_p, _q, _sc);
        _state.bellInst.setMatrixAt(bi, _m4);
      }
      _state.bellInst.instanceMatrix.needsUpdate = true;
    }

    /* Update flickering flames & camera-facing additive halo glow billboards */
    var sources = _state.flameSources;
    if (cam) _qBase.copy(cam.quaternion);
    else _qBase.identity();

    for (var i = 0; i < sources.length; i++) {
      var s = sources[i];
      var flick = 1.0;
      var swayF = 0;
      if (!reduce) {
        var w1 = Math.sin(time * 3.1 + s.ph);
        var w2 = Math.sin(time * 7.3 + s.ph * 1.7);
        var w3 = Math.cos(time * 13.7 + s.ph * 0.6);
        flick = 0.88 + 0.11 * w1 + 0.06 * w2 + 0.03 * w3;
        swayF = w2 * 0.014;
      }
      s._flick = flick;

      /* Flame core */
      if (!reduce) {
        _p.set(s.x + swayF, s.y + (flick - 1.0) * 0.04, s.z - swayF * 0.7);
        _e.set(swayF * 4.0, time * 0.9 + s.ph, -swayF * 3.0);
        _q.setFromEuler(_e);
        _sc.set(s.flameScale * (0.94 + (flick - 0.88) * 0.4), s.flameScale * flick, s.flameScale * (0.94 + (flick - 0.88) * 0.4));
        _m4.compose(_p, _q, _sc);
        _state.flameInst.setMatrixAt(i, _m4);
      }

      /* Additive halo billboard */
      _p.set(s.x, s.y, s.z);
      _sc.setScalar(s.haloSize * (reduce ? 1.0 : (0.95 + (flick - 0.88) * 0.45)));
      _m4.compose(_p, _qBase, _sc);
      _state.haloInst.setMatrixAt(i, _m4);
      if (!reduce) {
        _col.setRGB(s.rBase * flick, s.gBase * flick, s.bBase * flick);
        _state.haloInst.setColorAt(i, _col);
      }
    }
    if (!reduce) _state.flameInst.instanceMatrix.needsUpdate = true;
    _state.haloInst.instanceMatrix.needsUpdate = true;
    if (!reduce && _state.haloInst.instanceColor) _state.haloInst.instanceColor.needsUpdate = true;

    /* Sync ground light-pool intensity gently with parent lamp flicker */
    if (!reduce && _state.poolInst) {
      var pools = _state.poolSources;
      for (var pi = 0; pi < pools.length; pi++) {
        var ps = pools[pi];
        var pf = sources[ps.srcIdx] ? (sources[ps.srcIdx]._flick || 1.0) : 1.0;
        _p.set(ps.x, ps.y, ps.z);
        _q.identity();
        _sc.set(ps.size * (0.97 + (pf - 0.88) * 0.16), 1, ps.size * (0.97 + (pf - 0.88) * 0.16));
        _m4.compose(_p, _q, _sc);
        _state.poolInst.setMatrixAt(pi, _m4);
        _col.setRGB(1.0 * pf, 0.58 * pf, 0.24 * pf);
        _state.poolInst.setColorAt(pi, _col);
      }
      _state.poolInst.instanceMatrix.needsUpdate = true;
      if (_state.poolInst.instanceColor) _state.poolInst.instanceColor.needsUpdate = true;
    }
  }

  W.buildStairsAndLights = buildStairsAndLights;
  W.updateStairsLights = updateStairsLights;
})(typeof window !== 'undefined' ? window : globalThis);
