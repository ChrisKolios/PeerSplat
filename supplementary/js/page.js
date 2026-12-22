/* page.js — fills the parts of the page that come from page.data.js (authors,
 * links, citation, headline numbers, payload charts) and hides what is empty.
 */
(function () {
  'use strict';
  var PS = (window.PS = window.PS || {});

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) { n.className = cls; }
    if (text != null) { n.textContent = text; }
    return n;
  }
  function $(id) { return document.getElementById(id); }
  function hideSection(id) {
    var s = $(id);
    if (s) { s.hidden = true; }
    var links = document.querySelectorAll('a[href="#' + id + '"]');
    for (var i = 0; i < links.length; i++) {
      var li = links[i].closest('li');
      (li || links[i]).hidden = true;
    }
  }

  function hero(page) {
    var a = $('authors'), f = $('affiliations');
    var anyEqual = false;
    if (page.authors && page.authors.length) {
      page.authors.forEach(function (p, i) {
        var s = el('span', 'author');
        var name = p.url ? el('a', null, p.name) : document.createTextNode(p.name);
        if (p.url) { name.href = p.url; }
        s.appendChild(name);
        var marks = (p.aff && p.aff.length && page.affiliations.length > 1) ? p.aff.join(',') : '';
        if (p.equal) { marks += '*'; anyEqual = true; }
        if (marks) { s.appendChild(el('sup', null, marks)); }
        if (i < page.authors.length - 1) { s.appendChild(document.createTextNode(',')); }
        a.appendChild(s); a.appendChild(document.createTextNode(' '));
      });
      (page.affiliations || []).forEach(function (name, i) {
        var s = el('span');
        if (page.affiliations.length > 1) { s.appendChild(el('sup', null, String(i + 1))); }
        s.appendChild(document.createTextNode(name));
        f.appendChild(s);
      });
      if (anyEqual && page.equalNote) {
        var n = el('span');
        n.appendChild(el('sup', null, '*'));
        n.appendChild(document.createTextNode(page.equalNote));
        f.appendChild(n);
      }
    } else { a.hidden = true; f.hidden = true; }

    var L = page.links || {};
    [['paper', 'pill-paper', 'paper-text', L.paperNote, 'The paper'],
     ['code', 'pill-code', 'code-text', L.codeNote, 'The code']].forEach(function (t) {
      var pill = $(t[1]), text = $(t[2]), url = L[t[0]];
      if (url) {
        pill.href = url;
        var small = pill.querySelector('small');
        if (small) { small.remove(); }
        text.innerHTML = '';
        var link = el('a', null, url);
        link.href = url;
        text.appendChild(document.createTextNode(t[4] + ' is available at '));
        text.appendChild(link);
        text.appendChild(document.createTextNode('.'));
      } else if (!t[3]) {
        var s2 = pill.querySelector('small');
        if (s2) { s2.remove(); }
      }
    });

    if (page.bibtex) { $('bibtex').textContent = page.bibtex; } else { $('citation').hidden = true; }
    if (page.acknowledgment) { $('ack-text').textContent = page.acknowledgment; } else { $('ack').hidden = true; }
  }

  function tiles(list) {
    var box = $('ps-tiles');
    if (!box || !list || !list.length) { hideSection('highlights'); return; }
    list.forEach(function (t) {
      var d = el('div', 'ps-tile');
      d.appendChild(el('div', 'ps-tile-value', t.value));
      d.appendChild(el('div', 'ps-tile-label', t.label));
      if (t.note) { d.appendChild(el('div', 'ps-tile-note', t.note)); }
      box.appendChild(d);
    });
  }

  function payload(data) {
    var box = $('ps-payload');
    if (!box || !data || !data.scenes || !data.scenes.length) { return; }
    var seg = el('div', 'ps-segmented'), btns = [], chart = el('div', 'ps-bars');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Scene');
    function show(k) {
      btns.forEach(function (b, i) { b.setAttribute('aria-pressed', String(i === k)); });
      var rows = data.scenes[k].rows, max = 0;
      rows.forEach(function (r) { max = Math.max(max, r.mb); });
      chart.innerHTML = '';
      rows.forEach(function (r) {
        var row = el('div', 'ps-bar-row' + (r.ours ? ' is-ours' : ''));
        var name = el('div', 'ps-bar-name');
        name.appendChild(el('b', null, r.label));
        name.appendChild(el('span', null, r.sub));
        var track = el('div', 'ps-bar-track'), fill = el('div', 'ps-bar-fill');
        fill.style.width = Math.max(0.6, 100 * r.mb / max) + '%';
        track.appendChild(fill);
        track.appendChild(el('span', 'ps-bar-value', r.mb.toLocaleString('en-CA') + ' MB'));
        var q = el('div', 'ps-bar-q', r.psnr.toFixed(2) + ' dB');
        row.title = r.label + ' (' + r.sub + ') ' + r.mb + ' MB exchanged, ' + r.psnr.toFixed(2) + ' dB PSNR';
        row.appendChild(name); row.appendChild(track); row.appendChild(q);
        chart.appendChild(row);
      });
    }
    data.scenes.forEach(function (s, k) {
      var b = el('button', 'ps-btn', s.label);
      b.type = 'button';
      b.addEventListener('click', function () { show(k); });
      btns.push(b); seg.appendChild(b);
    });
    var head = el('div', 'ps-bars-head');
    head.appendChild(seg);
    var cols = el('div', 'ps-bar-row ps-bar-cols');
    cols.appendChild(el('div', 'ps-bar-name'));
    cols.appendChild(el('div', 'ps-bar-colname', 'Total bytes exchanged'));
    cols.appendChild(el('div', 'ps-bar-q', 'PSNR'));
    box.appendChild(head); box.appendChild(cols); box.appendChild(chart);
    show(0);
  }

  function link(list) {
    var box = $('ps-link');
    if (!box || !list || !list.length) { return; }
    var bar = el('div', 'ps-stack'), key = el('ul', 'ps-stack-key');
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', list.map(function (s) { return s.label + ' ' + s.pct + ' per cent'; }).join(', '));
    list.forEach(function (s, i) {
      var seg = el('div', 'ps-stack-seg ps-stack-' + (i + 1));
      seg.style.flexGrow = String(Math.max(s.pct, 0.6));
      seg.title = s.label + ', ' + s.pct + '% of the bytes (' + s.what + ')';
      if (s.pct >= 12) { seg.appendChild(el('span', null, s.pct.toFixed(0) + '%')); }
      bar.appendChild(seg);
      var li = el('li');
      li.appendChild(el('i', 'ps-stack-' + (i + 1)));
      li.appendChild(el('b', null, s.label));
      li.appendChild(el('span', null, (s.pct < 1 ? 'Under 1%' : s.pct.toFixed(0) + '%') + ', ' + s.what));
      key.appendChild(li);
    });
    box.appendChild(bar); box.appendChild(key);
  }

  function boot() {
    var page = PS.page || {}, res = PS.results || {};
    try { hero(page); } catch (e) { if (window.console) { console.error(e); } }
    tiles(res.tiles);
    payload(res.payload);
    link(res.link);
    if (!PS.videos || !PS.videos.length) { hideSection('videos'); }
    if (!PS.viewSets || !PS.viewSets.length) { var v = $('views-block'); if (v) { v.hidden = true; } }

    var nav = $('page-nav');
    if (nav) {
      try { if (window.matchMedia('(min-width: 801px)').matches) { nav.open = true; } } catch (e) { nav.open = true; }
      nav.addEventListener('click', function (e) {
        var a = e.target.closest ? e.target.closest('a') : null;
        if (a && nav.open && window.innerWidth <= 800) { nav.open = false; }
      });
    }
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); } else { boot(); }
})();
