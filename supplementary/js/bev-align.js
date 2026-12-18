/* bev-align.js — the bird's-eye-view summaries the two agents exchange, and the
 * planar motion that brings one onto the other.
 *
 * Each summary is a top-down image of an agent's Gaussian map in that agent's
 * own gravity-aligned frame. The slider moves agent j's summary from beside
 * agent i's to where the estimated transform places it.
 */
(function () {
  'use strict';

  var PS = (window.PS = window.PS || {});
  var MOUNT = 'ps-bev';
  var COL = { i: '#2b6cb0', j: '#d2691e' };

  function build(mount) {
    var el = PS.util.el, scenes = PS.scenes || {};
    var ids = Object.keys(scenes).filter(function (k) { return scenes[k].bev; })
      .sort(function (a, b) { return (scenes[a].order || 0) - (scenes[b].order || 0); });
    if (!ids.length) {
      mount.appendChild(el('p', 'ps-empty', 'The bird’s-eye-view images are not part of this copy of the page.'));
      return;
    }

    var state = { scene: ids[0], layer: 'colour', t: 0 };
    var imgs = {};                               /* "<scene>/<agent>/<layer>" -> Image */
    var playing = 0;

    var bar = el('div', 'ps-toolbar');
    var sceneSel = document.createElement('select');
    sceneSel.setAttribute('aria-label', 'Scene');
    ids.forEach(function (sid) {
      var o = document.createElement('option');
      o.value = sid;
      o.textContent = (scenes[sid].dataset ? scenes[sid].dataset + ' ' : '') + (scenes[sid].label || sid);
      sceneSel.appendChild(o);
    });
    var f1 = el('div', 'ps-field');
    f1.appendChild(el('span', null, 'Scene')); f1.appendChild(sceneSel); bar.appendChild(f1);

    var seg = el('div', 'ps-segmented'), layerBtns = {};
    [['colour', 'Colour'], ['height', 'Height']].forEach(function (it) {
      var b = el('button', 'ps-btn', it[1]);
      b.type = 'button';
      b.addEventListener('click', function () { state.layer = it[0]; refresh(); });
      layerBtns[it[0]] = b; seg.appendChild(b);
    });
    var f2 = el('div', 'ps-field');
    f2.appendChild(el('span', null, 'Layer')); f2.appendChild(seg); bar.appendChild(f2);
    mount.appendChild(bar);

    var stage = el('div', 'ps-bev-stage');
    var canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    stage.appendChild(canvas);
    mount.appendChild(stage);

    var row = el('div', 'ps-align-row');
    var btnPlay = el('button', 'ps-btn', 'Play');
    btnPlay.type = 'button';
    var input = document.createElement('input');
    input.type = 'range'; input.min = '0'; input.max = '1'; input.step = '0.005'; input.value = '0';
    input.setAttribute('aria-label', 'From separate summaries to the estimated alignment');
    row.appendChild(btnPlay);
    row.appendChild(el('span', 'ps-align-end', 'As exchanged'));
    row.appendChild(input);
    row.appendChild(el('span', 'ps-align-end', 'Aligned'));
    mount.appendChild(row);

    var readout = el('p', 'ps-readout');
    mount.appendChild(readout);

    function image(sid, who, layer) {
      var key = sid + '/' + who + '/' + layer;
      if (!imgs[key]) {
        var im = new Image();
        im.onload = draw;
        im.src = scenes[sid].bev[who][layer];
        imgs[key] = im;
      }
      return imgs[key];
    }

    function draw() {
      var b = scenes[state.scene].bev, I = b.i, J = b.j, T = b.j_to_i;
      var gap = 24, t = state.t;
      /* agent j's summary: centre and heading at both ends of the slider */
      var cj = [J.w / 2, J.h / 2];
      var c1 = [Math.cos(T.angle) * cj[0] - Math.sin(T.angle) * cj[1] + T.tx,
                Math.sin(T.angle) * cj[0] + Math.cos(T.angle) * cj[1] + T.ty];
      var c0 = [I.w + gap + J.w / 2, I.h / 2];
      var e = 0.5 - 0.5 * Math.cos(Math.PI * t);
      var c = [c0[0] + (c1[0] - c0[0]) * e, c0[1] + (c1[1] - c0[1]) * e], ang = T.angle * e;

      /* a fixed frame that holds both ends of the motion */
      var r = Math.hypot(J.w, J.h) / 2;
      var x0 = Math.min(0, c1[0] - r) - 8, y0 = Math.min(0, c1[1] - r, c0[1] - J.h / 2) - 8;
      var x1 = Math.max(I.w + gap + J.w, c1[0] + r) + 8, y1 = Math.max(I.h, c1[1] + r, c0[1] + J.h / 2) + 8;
      var cssW = Math.max(1, stage.clientWidth), scale = cssW / (x1 - x0), cssH = (y1 - y0) * scale;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
      canvas.style.height = cssH + 'px';
      var g = canvas.getContext('2d');
      g.setTransform(dpr * scale, 0, 0, dpr * scale, -x0 * dpr * scale, -y0 * dpr * scale);
      g.clearRect(x0, y0, x1 - x0, y1 - y0);
      g.imageSmoothingEnabled = false;

      var a = image(state.scene, 'i', state.layer), bimg = image(state.scene, 'j', state.layer);
      function frame(w, h, col, name) {
        g.lineWidth = 1.6 / scale * (cssW / 800 + 0.6);
        g.strokeStyle = col;
        g.strokeRect(0, 0, w, h);
        g.fillStyle = col;
        g.font = '600 ' + (13 / scale) + 'px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
        g.fillText(name, 3 / scale, -5 / scale);
      }
      if (a.complete && a.naturalWidth) { g.drawImage(a, 0, 0, I.w, I.h); }
      frame(I.w, I.h, COL.i, 'agent i');
      g.save();
      g.translate(c[0], c[1]); g.rotate(ang); g.translate(-cj[0], -cj[1]);
      g.globalAlpha = 1 - 0.4 * e;                 /* let agent i's summary show through where they overlap */
      if (bimg.complete && bimg.naturalWidth) { g.drawImage(bimg, 0, 0, J.w, J.h); }
      g.globalAlpha = 1;
      frame(J.w, J.h, COL.j, 'agent j');
      g.restore();
      canvas.setAttribute('aria-label', 'Bird’s-eye-view summaries of agent i and agent j, ' +
        (t > 0.99 ? 'overlaid at the estimated alignment.' : 'before alignment.'));
    }

    function refresh() {
      var b = scenes[state.scene].bev;
      Object.keys(layerBtns).forEach(function (k) { layerBtns[k].setAttribute('aria-pressed', String(k === state.layer)); });
      readout.textContent = 'Each summary is a top-down image of one agent’s Gaussian map at ' +
        Math.round(b.res_m * 100) + ' cm per cell (' + b.i.w + ' × ' + b.i.h + ' cells for agent i and ' + b.j.w + ' × ' + b.j.h +
        ' cells for agent j). The estimated transform rotates the summary of agent j by ' +
        Math.abs(b.j_to_i.angle * 180 / Math.PI).toFixed(0) + '°.';
      draw();
    }

    function setT(t) { state.t = Math.min(1, Math.max(0, t)); input.value = String(state.t); draw(); }
    function stop() { if (playing) { cancelAnimationFrame(playing); playing = 0; } btnPlay.textContent = 'Play'; }
    btnPlay.addEventListener('click', function () {
      if (playing) { stop(); return; }
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setT(state.t > 0.5 ? 0 : 1); return; }
      if (state.t > 0.995) { setT(0); }
      btnPlay.textContent = 'Pause';
      var t0 = null, from = state.t;
      var step = function (now) {
        if (t0 == null) { t0 = now; }
        var u = Math.min(1, from + (now - t0) / 3000);
        setT(u);
        if (u < 1) { playing = requestAnimationFrame(step); } else { stop(); }
      };
      playing = requestAnimationFrame(step);
    });
    input.addEventListener('input', function () { stop(); setT(parseFloat(input.value) || 0); });
    sceneSel.addEventListener('change', function () { stop(); state.scene = sceneSel.value; state.t = 0; input.value = '0'; refresh(); });
    if (typeof ResizeObserver === 'function') { new ResizeObserver(draw).observe(stage); }
    else { window.addEventListener('resize', draw); }
    refresh();
    PS.bev = { setT: setT };
  }

  function boot() {
    var mount = document.getElementById(MOUNT);
    if (!mount) { return; }
    try { build(mount); }
    catch (err) { if (window.console) { console.error('[ps-bev]', err); } }
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); } else { boot(); }
})();
