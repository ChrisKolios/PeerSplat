/* view-compare.js — rendered views of an agent's map at a viewpoint of its peer.
 * A divider wipes between two of: the map the agent built alone, its map after
 * distillation, and the peer's camera image at that pose.
 */
(function () {
  'use strict';

  var PS = (window.PS = window.PS || {});
  var MOUNT = 'ps-views';

  function build(mount) {
    var el = PS.util.el;
    var sets = (PS.viewSets || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    if (!sets.length) {
      mount.appendChild(el('p', 'ps-empty', 'The rendered views are not part of this copy of the page.'));
      return;
    }
    var cur = sets[0], split = 0.5;

    var bar = el('div', 'ps-toolbar');
    function field(label, node) {
      var f = el('div', 'ps-field');
      f.appendChild(el('span', null, label)); f.appendChild(node); bar.appendChild(f);
    }
    function select(label) {
      var s = document.createElement('select');
      s.setAttribute('aria-label', label);
      field(label, s);
      return s;
    }
    var viewSel = select('View'), leftSel = select('Left of the divider'), rightSel = select('Right of the divider');
    sets.forEach(function (s, i) {
      var o = document.createElement('option');
      o.value = String(i); o.textContent = s.label || s.id;
      viewSel.appendChild(o);
    });
    mount.appendChild(bar);

    var stage = el('div', 'ps-depth-stage');
    var imgR = document.createElement('img'), imgL = document.createElement('img');
    imgL.className = 'ps-sensor';
    imgL.draggable = imgR.draggable = false;
    stage.appendChild(imgR); stage.appendChild(imgL);
    var tags = el('div', 'ps-pane-tags'), tagL = el('span'), tagR = el('span');
    tags.appendChild(tagL); tags.appendChild(tagR);
    stage.appendChild(tags);
    var divider = el('div', 'ps-divider');
    divider.setAttribute('role', 'slider');
    divider.setAttribute('tabindex', '0');
    divider.setAttribute('aria-label', 'Split between the two renders');
    divider.setAttribute('aria-valuemin', '0');
    divider.setAttribute('aria-valuemax', '100');
    divider.setAttribute('aria-orientation', 'vertical');
    stage.appendChild(divider);
    mount.appendChild(stage);
    mount.appendChild(el('p', 'ps-hint',
      'Drag across the image to move the divider. Black pixels are parts of the view that the map does not cover.'));

    function byId(id) {
      for (var i = 0; i < cur.images.length; i++) { if (cur.images[i].id === id) { return cur.images[i]; } }
      return cur.images[0];
    }
    function setSplit(f) {
      split = Math.min(1, Math.max(0, f));
      var pct = split * 100;
      divider.style.left = pct + '%';
      imgL.style.clipPath = imgL.style.webkitClipPath = 'inset(0 ' + (100 - pct) + '% 0 0)';
      divider.setAttribute('aria-valuenow', String(Math.round(pct)));
    }
    function paint() {
      var l = byId(leftSel.value), r = byId(rightSel.value);
      imgL.src = l.src; imgR.src = r.src;
      imgL.alt = l.label + ', ' + cur.label + '.'; imgR.alt = r.label + ', ' + cur.label + '.';
      tagL.textContent = l.label; tagR.textContent = r.label;
    }
    function setView(s) {
      cur = s;
      stage.style.aspectRatio = (s.width || 4) + ' / ' + (s.height || 3);
      [leftSel, rightSel].forEach(function (sel) {
        sel.innerHTML = '';
        s.images.forEach(function (im) {
          var o = document.createElement('option');
          o.value = im.id; o.textContent = im.label;
          sel.appendChild(o);
        });
      });
      var pair = s.default_pair || [s.images[0].id, s.images[Math.min(1, s.images.length - 1)].id];
      leftSel.value = pair[0]; rightSel.value = pair[1];
      paint();
    }
    viewSel.addEventListener('change', function () { setView(sets[parseInt(viewSel.value, 10) || 0]); });
    leftSel.addEventListener('change', paint);
    rightSel.addEventListener('change', paint);

    (function drag() {
      var on = false;
      function frac(e) { var r = stage.getBoundingClientRect(); return (e.clientX - r.left) / Math.max(1, r.width); }
      stage.addEventListener('pointerdown', function (e) {
        on = true;
        try { stage.setPointerCapture(e.pointerId); } catch (err) {}
        setSplit(frac(e)); e.preventDefault();
      });
      stage.addEventListener('pointermove', function (e) { if (on) { setSplit(frac(e)); e.preventDefault(); } });
      function end(e) { if (on) { on = false; try { stage.releasePointerCapture(e.pointerId); } catch (err) {} } }
      stage.addEventListener('pointerup', end);
      stage.addEventListener('pointercancel', end);
      divider.addEventListener('keydown', function (e) {
        var s = e.shiftKey ? 0.1 : 0.02;
        if (e.key === 'ArrowLeft') { setSplit(split - s); }
        else if (e.key === 'ArrowRight') { setSplit(split + s); }
        else { return; }
        e.preventDefault();
      });
    })();

    setSplit(0.5);
    setView(sets[0]);
  }

  function boot() {
    var mount = document.getElementById(MOUNT);
    if (!mount) { return; }
    try { build(mount); }
    catch (err) { if (window.console) { console.error('[ps-views]', err); } }
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); } else { boot(); }
})();
