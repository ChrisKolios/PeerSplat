/* explorer.js — the two-agent map explorer.
 *
 * One WebGL canvas, one camera, two stages:
 *   "align"  both agents' own maps. A slider carries agent j's map from its own
 *            start frame to the frame of agent i with the estimated transform.
 *   "share"  one agent's map, wiped between what it built alone (left of the
 *            divider) and what it holds after distillation (right).
 * Points can be drawn in their own colours or tinted by the agent they came from.
 * Data arrives as classic scripts (see ps-loader). Depends on THREE r147,
 * OrbitControls and the fat-line example classes under vendor/.
 */
(function () {
  'use strict';

  var PS = (window.PS = window.PS || {});
  var MOUNT = 'ps-explorer';
  var COL = { i: '#4c9be8', j: '#f0954a' };          /* agent colours on the dark stage */
  var OTHER = { i: 'j', j: 'i' };

  var LITTLE_ENDIAN = (function () {
    var b = new ArrayBuffer(2);
    new DataView(b).setInt16(0, 1, true);
    return new Int16Array(b)[0] === 1;
  })();

  function b64ToBytes(b64) {
    var bin = atob(b64), n = bin.length, out = new Uint8Array(n);
    for (var i = 0; i < n; i++) { out[i] = bin.charCodeAt(i); }
    return out;
  }

  /* xyz: Int16, little-endian, quantised to the payload's bbox */
  function decodeXYZ(b64, bbox, n) {
    var bytes = b64ToBytes(b64), q;
    if (LITTLE_ENDIAN) {
      q = new Int16Array(bytes.buffer, bytes.byteOffset, n * 3);
    } else {
      q = new Int16Array(n * 3);
      var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      for (var k = 0; k < q.length; k++) { q[k] = dv.getInt16(k * 2, true); }
    }
    var mn = bbox.min, mx = bbox.max, pos = new Float32Array(n * 3);
    var s = [(mx[0] - mn[0]) / 65535, (mx[1] - mn[1]) / 65535, (mx[2] - mn[2]) / 65535];
    for (var i = 0; i < n * 3; i += 3) {
      pos[i] = mn[0] + (q[i] + 32768) * s[0];
      pos[i + 1] = mn[1] + (q[i + 1] + 32768) * s[1];
      pos[i + 2] = mn[2] + (q[i + 2] + 32768) * s[2];
    }
    return pos;
  }

  /* a copy of the colours tinted by agent: the hue says whose observations a
     point comes from, the brightness keeps the structure of the scene readable */
  function tinted(rgb, n, own, src) {
    var a = new THREE.Color(COL[own]), b = new THREE.Color(COL[OTHER[own]]);
    var out = new Uint8Array(n * 3);
    for (var i = 0, j = 0; i < n; i++, j += 3) {
      var lum = (0.299 * rgb[j] + 0.587 * rgb[j + 1] + 0.114 * rgb[j + 2]) / 255;
      var k = 0.28 + 0.95 * lum, c = (src && src[i]) ? b : a;
      out[j] = Math.min(255, 255 * c.r * k);
      out[j + 1] = Math.min(255, 255 * c.g * k);
      out[j + 2] = Math.min(255, 255 * c.b * k);
    }
    return out;
  }

  function flat(list) {
    var a = new Float32Array(list.length * 3);
    for (var i = 0, j = 0; i < list.length; i++, j += 3) {
      a[j] = list[i][0]; a[j + 1] = list[i][1]; a[j + 2] = list[i][2];
    }
    return a;
  }

  function build(mount) {
    var el = PS.util.el;
    var scenes = PS.scenes;
    if (!scenes || !Object.keys(scenes).length) {
      mount.appendChild(el('p', 'ps-empty', 'The map data files are not part of this copy of the page.'));
      return;
    }
    var sceneIds = Object.keys(scenes).sort(function (a, b) {
      return (scenes[a].order || 0) - (scenes[b].order || 0);
    });

    /* ---------------- controls ---------------- */
    var bar = el('div', 'ps-toolbar');
    function field(label, node) {
      var f = el('div', 'ps-field');
      f.appendChild(el('span', null, label));
      f.appendChild(node);
      bar.appendChild(f);
      return f;
    }
    function segmented(label, items, onPick) {
      var box = el('div', 'ps-segmented');
      box.setAttribute('role', 'group');
      box.setAttribute('aria-label', label);
      var btns = {};
      items.forEach(function (it) {
        var b = el('button', 'ps-btn', it[1]);
        b.type = 'button';
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', function () { onPick(it[0]); });
        btns[it[0]] = b;
        box.appendChild(b);
      });
      box.set = function (id) {
        Object.keys(btns).forEach(function (k) { btns[k].setAttribute('aria-pressed', String(k === id)); });
      };
      return box;
    }

    var sceneSel = document.createElement('select');
    sceneSel.setAttribute('aria-label', 'Scene');
    sceneIds.forEach(function (sid) {
      var o = document.createElement('option');
      o.value = sid;
      o.textContent = (scenes[sid].dataset ? scenes[sid].dataset + ' ' : '') + (scenes[sid].label || sid);
      sceneSel.appendChild(o);
    });
    field('Scene', sceneSel);

    var stageSeg = segmented('Stage', [['align', 'Stage 1 Alignment'], ['share', 'Stage 2 Distillation']], setStage);
    field('Stage', stageSeg);
    var agentSeg = segmented('Map of', [['i', 'Agent i'], ['j', 'Agent j']], setAgent);
    var agentField = field('Map of', agentSeg);
    var colourSeg = segmented('Point colour', [['rgb', 'Appearance'], ['agent', 'By agent']], setColour);
    field('Point colour', colourSeg);

    var checks = el('div', 'ps-checks');
    function check(text, on) {
      var l = el('label', 'ps-check'), i = document.createElement('input');
      i.type = 'checkbox'; i.checked = !!on;
      l.appendChild(i); l.appendChild(document.createTextNode(text));
      checks.appendChild(l);
      i.addEventListener('change', function () { requestRender(); });
      return i;
    }
    var cbTraj = check('Trajectories', true);
    var cbEdges = check('Cross-agent edges', true);
    field('Show', checks);

    var viewRow = el('div', 'ps-btnrow');
    var btnReset = el('button', 'ps-btn', 'Reset'), btnTop = el('button', 'ps-btn', 'Top view');
    btnReset.type = btnTop.type = 'button';
    viewRow.appendChild(btnReset); viewRow.appendChild(btnTop);
    field('View', viewRow);

    var sizeInput = document.createElement('input');
    sizeInput.type = 'range'; sizeInput.min = '0.4'; sizeInput.max = '3'; sizeInput.step = '0.1'; sizeInput.value = '1.4';
    sizeInput.setAttribute('aria-label', 'Point size');
    field('Point size', sizeInput);
    mount.appendChild(bar);

    /* ---------------- stage ---------------- */
    var stage = el('div', 'ps-stage');
    var canvas = document.createElement('canvas');
    stage.appendChild(canvas);

    var divider = el('div', 'ps-divider');
    divider.setAttribute('role', 'slider');
    divider.setAttribute('tabindex', '0');
    divider.setAttribute('aria-label', 'Split between the map built alone and the map after distillation');
    divider.setAttribute('aria-valuemin', '5');
    divider.setAttribute('aria-valuemax', '95');
    divider.setAttribute('aria-orientation', 'vertical');
    stage.appendChild(divider);

    var overlay = el('div', 'ps-overlay');
    var ovText = el('p', null, 'Loading the maps');
    var ovBar = el('div', 'ps-bar'), ovFill = document.createElement('i');
    ovBar.appendChild(ovFill);
    var ovBtn = el('button', 'ps-btn', 'Try again');
    ovBtn.type = 'button'; ovBtn.hidden = true;
    overlay.appendChild(ovText); overlay.appendChild(ovBar); overlay.appendChild(ovBtn);
    stage.appendChild(overlay);

    var labL = el('div', 'ps-pane-label'), labR = el('div', 'ps-pane-label');
    var panes = el('div', 'ps-map-panes');
    panes.appendChild(labL); panes.appendChild(labR);
    var wrap = el('div', 'ps-map-stagewrap');
    wrap.appendChild(stage); wrap.appendChild(panes);
    mount.appendChild(wrap);

    /* the alignment slider, shown under the stage in the first stage only */
    var alignRow = el('div', 'ps-align-row');
    var btnPlay = el('button', 'ps-btn', 'Play');
    btnPlay.type = 'button';
    var alignInput = document.createElement('input');
    alignInput.type = 'range'; alignInput.min = '0'; alignInput.max = '1'; alignInput.step = '0.005'; alignInput.value = '0';
    alignInput.setAttribute('aria-label', 'From unknown start frames to the estimated alignment');
    alignRow.appendChild(btnPlay);
    alignRow.appendChild(el('span', 'ps-align-end', 'Unknown start frames'));
    alignRow.appendChild(alignInput);
    alignRow.appendChild(el('span', 'ps-align-end', 'Aligned'));
    mount.appendChild(alignRow);

    var legend = el('div', 'ps-legend');
    function legendItem(text, color) {
      var s = el('span'), i = document.createElement('i');
      i.style.borderTopColor = color;
      s.appendChild(i); s.appendChild(document.createTextNode(text));
      legend.appendChild(s);
    }
    legendItem('agent i', COL.i);
    legendItem('agent j', COL.j);
    legendItem('verified cross-agent edge', '#94a3b8');
    mount.appendChild(legend);

    var readout = el('p', 'ps-readout');
    readout.setAttribute('aria-live', 'polite');
    mount.appendChild(readout);
    var hint = el('p', 'ps-hint',
      'Drag to orbit, scroll or pinch to zoom, and right-drag to pan. The ceiling is removed to show the interior.');
    mount.appendChild(hint);

    /* ---------------- three.js ---------------- */
    var renderer, camera, controls, world, jFrame;
    var nodes = {};                       /* arm id -> THREE.Points of the current scene */
    var trajLines = {}, edgeLines = null;
    var fatMats = [], lineRes = new THREE.Vector2(1, 1);
    var state = { scene: null, stage: 'align', agent: 'i', colour: 'agent', t: 0, split: 0.5 };
    var qOwn = new THREE.Quaternion(), pOwn = new THREE.Vector3(), qId = new THREE.Quaternion();
    var needs = false, loadSeq = 0, pending = [], sceneDiag = 1, playing = 0;

    function requestRender() {
      if (needs) { return; }
      needs = true;
      requestAnimationFrame(function () { needs = false; draw(); });
    }

    function initGL() {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false });
      renderer.setClearColor(0x0b1220, 1);
      camera = new THREE.PerspectiveCamera(55, 16 / 10, 0.01, 2000);
      world = new THREE.Scene();
      jFrame = new THREE.Group();
      jFrame.matrixAutoUpdate = false;
      world.add(jFrame);
      controls = new THREE.OrbitControls(camera, stage);
      controls.enableDamping = false;
      controls.rotateSpeed = 0.7;
      controls.zoomSpeed = 0.9;
      controls.addEventListener('change', requestRender);
      canvas.addEventListener('webglcontextlost', function (e) {
        e.preventDefault();
        showOverlay('The graphics context was lost. Reload the page to continue.', function () { window.location.reload(); }, 'Reload');
      }, false);
      resize();
    }

    function resize() {
      if (!renderer) { return; }
      var w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      lineRes.set(w, h);
      fatMats.forEach(function (m) { m.resolution.copy(lineRes); });
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      requestRender();
    }

    function showOverlay(text, handler, btnLabel) {
      ovText.textContent = text;
      ovBar.hidden = !!handler;
      ovBtn.hidden = !handler;
      ovBtn.textContent = btnLabel || 'Try again';
      ovBtn.onclick = handler || null;
      overlay.hidden = false;
    }

    function dispose(o) {
      if (!o) { return; }
      if (o.parent) { o.parent.remove(o); }
      if (o.geometry) { o.geometry.dispose(); }
      if (o.material) {
        var k = fatMats.indexOf(o.material);
        if (k >= 0) { fatMats.splice(k, 1); }
        o.material.dispose();
      }
    }

    function clearScene() {
      Object.keys(nodes).forEach(function (k) { dispose(nodes[k]); });
      nodes = {};
      dispose(trajLines.i); dispose(trajLines.j); dispose(edgeLines);
      trajLines = {}; edgeLines = null;
    }

    function line(pts, color) {
      var a = flat(pts), l;
      if (THREE.Line2 && THREE.LineGeometry && THREE.LineMaterial) {
        var g = new THREE.LineGeometry();
        g.setPositions(a);
        var m = new THREE.LineMaterial({ color: new THREE.Color(color), linewidth: 2.4 });
        m.resolution.copy(lineRes);
        fatMats.push(m);
        l = new THREE.Line2(g, m);
      } else {
        var bg = new THREE.BufferGeometry();
        bg.setAttribute('position', new THREE.BufferAttribute(a, 3));
        l = new THREE.Line(bg, new THREE.LineBasicMaterial({ color: new THREE.Color(color) }));
      }
      l.frustumCulled = false;
      l.renderOrder = 2;
      return l;
    }

    function buildStatics(sc) {
      trajLines.i = line(sc.trajs.i, COL.i);
      world.add(trajLines.i);
      trajLines.j = line(sc.trajs.j, COL.j);
      jFrame.add(trajLines.j);
      if (sc.edges && sc.edges.length) {
        var a = new Float32Array(sc.edges.length * 6);
        sc.edges.forEach(function (e, i) { a.set(e, i * 6); });
        var g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(a, 3));
        edgeLines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.85 }));
        edgeLines.frustumCulled = false;
        edgeLines.renderOrder = 3;
        world.add(edgeLines);
      }
      var m = new THREE.Matrix4(), r = sc.own_from_common_j;
      m.set(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], r[12], r[13], r[14], r[15]);
      m.decompose(pOwn, qOwn, new THREE.Vector3());
    }

    function buildArm(sid, arm) {
      var key = sid + '/' + arm, p = PS.maps && PS.maps[key];
      if (!p || nodes[arm]) { return; }
      var who = arm.slice(-1);
      var pos = decodeXYZ(p.xyz, p.bbox, p.n);
      var rgb = b64ToBytes(p.rgb);
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.computeBoundingBox();
      var pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.01, sizeAttenuation: true, vertexColors: true }));
      pts.frustumCulled = false;
      pts.userData.rgb = new THREE.BufferAttribute(rgb, 3, true);
      pts.userData.tint = new THREE.BufferAttribute(tinted(rgb, p.n, who, p.src ? b64ToBytes(p.src) : null), 3, true);
      nodes[arm] = pts;
      /* agent j's own map moves with its frame in the first stage */
      (arm === 'own_j' ? jFrame : world).add(pts);
      delete PS.maps[key];                   /* the geometry holds the data now */
      applyColour();
      applyPointSize();
    }

    function applyColour() {
      Object.keys(nodes).forEach(function (k) {
        var n = nodes[k];
        n.geometry.setAttribute('color', state.colour === 'agent' ? n.userData.tint : n.userData.rgb);
      });
      requestRender();
    }

    function applyPointSize() {
      var s = Math.max(sceneDiag / 900, 1e-4) * (parseFloat(sizeInput.value) || 1) * 2.2;
      Object.keys(nodes).forEach(function (k) { nodes[k].material.size = s; });
      requestRender();
    }

    function applyAlign() {
      var t = state.stage === 'align' ? state.t : 1;
      var q = qOwn.clone().slerp(qId, t), p = pOwn.clone().multiplyScalar(1 - t);
      jFrame.matrix.compose(p, q, new THREE.Vector3(1, 1, 1));
      jFrame.matrixWorldNeedsUpdate = true;
      requestRender();
    }

    function upVector() {
      var u = scenes[state.scene].up || [0, 1, 0];
      return new THREE.Vector3(u[0], u[1], u[2]).normalize();
    }

    function frame(mode) {
      var box = new THREE.Box3();
      ['own_i', 'own_j', 'stu_i', 'stu_j'].forEach(function (k) {
        if (nodes[k]) { box.union(nodes[k].geometry.boundingBox); }
      });
      if (box.isEmpty()) { return; }
      var c = box.getCenter(new THREE.Vector3());
      sceneDiag = Math.max(box.getSize(new THREE.Vector3()).length(), 1e-3);
      var dist = sceneDiag / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) * 0.8;
      var up = upVector(), dir;
      camera.up.copy(up);
      var a = Math.abs(up.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      var side = new THREE.Vector3().crossVectors(up, a).normalize();
      var fwd = new THREE.Vector3().crossVectors(side, up).normalize();
      if (mode === 'top') {
        dir = up.clone();
        camera.up.copy(fwd);
      } else {
        dir = up.clone().multiplyScalar(0.8).add(fwd.multiplyScalar(0.5)).add(side.multiplyScalar(0.35)).normalize();
      }
      camera.position.copy(c).add(dir.multiplyScalar(dist));
      camera.near = Math.max(sceneDiag / 5000, 0.002);
      camera.far = sceneDiag * 40;
      camera.updateProjectionMatrix();
      controls.target.copy(c);
      controls.update();
      applyPointSize();
    }

    function show(list) {
      Object.keys(nodes).forEach(function (k) { nodes[k].visible = list.indexOf(k) >= 0; });
    }

    function draw() {
      if (!renderer) { return; }
      var w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
      var aligned = state.stage === 'share' || state.t > 0.995;
      if (trajLines.i) { trajLines.i.visible = cbTraj.checked; trajLines.j.visible = cbTraj.checked; }
      if (edgeLines) { edgeLines.visible = cbEdges.checked && aligned; }
      renderer.setViewport(0, 0, w, h);
      if (state.stage === 'align') {
        renderer.setScissorTest(false);
        show(['own_i', 'own_j']);
        renderer.render(world, camera);
        return;
      }
      var x = Math.round(state.split * w);
      renderer.setScissorTest(true);
      show(['own_' + state.agent]);
      renderer.setScissor(0, 0, x, h);
      renderer.render(world, camera);
      show(['stu_' + state.agent]);
      renderer.setScissor(x, 0, Math.max(0, w - x), h);
      renderer.render(world, camera);
      renderer.setScissorTest(false);
    }

    /* ---------------- text ---------------- */
    function paint() {
      var sc = scenes[state.scene], a = state.agent, share = state.stage === 'share';
      stageSeg.set(state.stage); agentSeg.set(a); colourSeg.set(state.colour);
      agentField.hidden = !share;
      divider.hidden = !share;
      panes.hidden = !share;
      alignRow.hidden = share;
      function label(box, title, sub) {
        box.innerHTML = '';
        box.appendChild(el('span', 'ps-arm', title));
        box.appendChild(el('span', 'ps-gate', sub));
      }
      label(labL, 'Agent ' + a + ' alone', 'map trained on its own frames');
      label(labR, 'Agent ' + a + ' with PeerSplat', 'map after distillation from agent ' + OTHER[a]);
      if (share) {
        var pct = sc.peer_share && sc.peer_share[a] != null ? (100 * sc.peer_share[a]).toFixed(0) : null;
        readout.textContent = 'Drag the divider to compare the two maps. ' + (state.colour === 'agent'
          ? 'Points in the colour of agent ' + OTHER[a] + ' lie outside the map that agent ' + a + ' built alone' +
            (pct ? ' (about ' + pct + '% of the points shown).' : '.')
          : 'Set the point colour to By agent to see the regions learned from the peer.');
      } else {
        readout.textContent = 'Each agent starts at the origin of its own frame, so the two maps of the same room do not ' +
          'coincide before alignment. Drag the slider or press Play to apply the transform that PeerSplat estimated.';
      }
    }

    /* ---------------- loading ---------------- */
    function wanted() {
      return state.stage === 'align' ? ['own_i', 'own_j'] : ['own_' + state.agent, 'stu_' + state.agent];
    }

    function load(refit) {
      var sid = state.scene, sc = scenes[sid], seq = ++loadSeq;
      pending.forEach(function (h) { if (h && h.cancel) { h.cancel(); } });
      pending = [];
      paint();
      applyAlign();
      var need = wanted().filter(function (a) { return !nodes[a]; });
      var done = function (failed) {
        if (seq !== loadSeq) { return; }
        if (failed) {
          showOverlay('The map data for this scene could not be loaded.', function () { load(refit); });
          return;
        }
        overlay.hidden = true;
        if (refit) { frame('reset'); } else { applyPointSize(); }
      };
      if (!need.length) { done(); return; }
      showOverlay('Loading the maps');
      ovFill.style.width = '3%';
      var left = need.length, failed = false;
      need.forEach(function (arm) {
        pending.push(PS.load(sc.arms[arm].file, {
          expect: 'maps.' + sid + '/' + arm,
          timeoutMs: 40000,
          onProgress: function (e, t) { if (seq === loadSeq) { ovFill.style.width = Math.min(96, 3 + 93 * e / t) + '%'; } },
          onDone: function () {
            if (seq !== loadSeq) { return; }
            buildArm(sid, arm);
            if (--left <= 0) { done(failed); }
          },
          onError: function (why) {
            if (seq !== loadSeq || why === 'cancelled') { return; }
            failed = true;
            if (--left <= 0) { done(failed); }
          }
        }));
      });
    }

    /* ---------------- state changes ---------------- */
    function setScene(sid) {
      stopPlay();
      clearScene();
      state.scene = sid;
      buildStatics(scenes[sid]);
      setT(0);
      load(true);
    }
    function setStage(s) { stopPlay(); state.stage = s; load(!Object.keys(nodes).length); }
    function setAgent(a) { state.agent = a; load(false); }
    function setColour(c) { state.colour = c; applyColour(); paint(); }
    function setT(t) {
      state.t = Math.min(1, Math.max(0, t));
      alignInput.value = String(state.t);
      applyAlign();
    }
    function setSplit(f) {
      state.split = Math.min(0.95, Math.max(0.05, f));
      divider.style.left = (state.split * 100) + '%';
      divider.setAttribute('aria-valuenow', String(Math.round(state.split * 100)));
      requestRender();
    }

    function stopPlay() {
      if (playing) { cancelAnimationFrame(playing); playing = 0; }
      btnPlay.textContent = 'Play';
    }
    function play() {
      if (playing) { stopPlay(); return; }
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduce) { setT(state.t > 0.5 ? 0 : 1); return; }
      if (state.t > 0.995) { setT(0); }
      btnPlay.textContent = 'Pause';
      var t0 = null, from = state.t;
      var step = function (now) {
        if (t0 == null) { t0 = now; }
        var u = Math.min(1, (now - t0) / (3500 * (1 - from) + 300));
        setT(from + (1 - from) * (0.5 - 0.5 * Math.cos(Math.PI * u)));
        if (u < 1) { playing = requestAnimationFrame(step); } else { stopPlay(); }
      };
      playing = requestAnimationFrame(step);
    }

    /* ---------------- wiring ---------------- */
    sceneSel.addEventListener('change', function () { setScene(sceneSel.value); });
    alignInput.addEventListener('input', function () { stopPlay(); setT(parseFloat(alignInput.value) || 0); });
    btnPlay.addEventListener('click', play);
    btnReset.addEventListener('click', function () { frame('reset'); });
    btnTop.addEventListener('click', function () { frame('top'); });
    sizeInput.addEventListener('input', applyPointSize);

    (function dividerDrag() {
      var dragging = false;
      function frac(e) {
        var r = stage.getBoundingClientRect();
        return (e.clientX - r.left) / Math.max(1, r.width);
      }
      divider.addEventListener('pointerdown', function (e) {
        dragging = true;
        divider.setPointerCapture(e.pointerId);
        e.preventDefault(); e.stopPropagation();
      });
      divider.addEventListener('pointermove', function (e) {
        if (dragging) { setSplit(frac(e)); e.preventDefault(); }
      });
      function end(e) {
        if (!dragging) { return; }
        dragging = false;
        try { divider.releasePointerCapture(e.pointerId); } catch (err) {}
      }
      divider.addEventListener('pointerup', end);
      divider.addEventListener('pointercancel', end);
      divider.addEventListener('keydown', function (e) {
        var s = e.shiftKey ? 0.1 : 0.02;
        if (e.key === 'ArrowLeft') { setSplit(state.split - s); }
        else if (e.key === 'ArrowRight') { setSplit(state.split + s); }
        else { return; }
        e.preventDefault();
      });
    })();

    if (typeof ResizeObserver === 'function') { new ResizeObserver(resize).observe(stage); }
    else { window.addEventListener('resize', resize); }

    initGL();
    setSplit(0.5);
    sceneSel.value = sceneIds[0];
    setScene(sceneIds[0]);
    PS.explorer = { state: state, setStage: setStage, setT: setT, setAgent: setAgent, setColour: setColour, setScene: setScene };
  }

  function boot() {
    var mount = document.getElementById(MOUNT);
    if (!mount) { return; }
    var fail = function (msg) {
      mount.innerHTML = '';
      var p = document.createElement('p');
      p.className = 'ps-empty';
      p.textContent = msg;
      mount.appendChild(p);
    };
    if (typeof THREE === 'undefined' || !THREE.OrbitControls) {
      fail('The 3D explorer could not start because its graphics library did not load.');
      return;
    }
    var start = function () {
      try { build(mount); }
      catch (err) {
        fail('The 3D explorer could not start in this browser.');
        if (window.console) { console.error('[ps-explorer]', err); }
      }
    };
    if (PS.whenNear) { PS.whenNear(mount, start, { settleMs: 300 }); } else { start(); }
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
