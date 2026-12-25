/* Inspection robot view: the aisle, the patrol and the decision after it. */
(function () {
  'use strict';
  var P = window.Patrol, $ = function (s) { return document.querySelector(s); };
  var X = [190, 460, 730, 1000], HOME = 60, id = 'idle', token = 0, x = HOME, LOOP = ['Drive to the rack', 'Line up', 'Read', 'Compare', 'Report'];
  function unit(rx, y, color) { return '<rect x="' + (rx - 58) + '" y="' + y + '" width="116" height="24" fill="#fff" stroke="#14242e" stroke-width="2"/><circle cx="' + (rx - 44) + '" cy="' + (y + 12) + '" r="5" fill="' + color + '" stroke="#14242e"/>'; }
  function draw(marks) {
    var s = '<rect y="222" width="1200" height="5" fill="#bccad1"/><text x="22" y="246">Dock</text>';
    X.forEach(function (rx, i) {
      /* Small lights show what the robot saw. The outline shows what it concluded. */
      var m = marks[i], edge = m && m.result !== 'normal' ? '#b92c1a' : m ? '#17733c' : '#5b707b', cols = m ? m.lights : [];
      s += '<rect x="' + (rx - 72) + '" y="12" width="144" height="150" fill="#5b707b" stroke="' + edge + '" stroke-width="6"/>' + [44, 74, 104, 134].map(function (y, n) { return unit(rx, y, { green: '#57c07d', amber: '#ffb000', off: '#14242e' }[cols[n] || cols[0]] || '#dfe6e9'); }).join('') + '<text x="' + rx + '" y="34" text-anchor="middle" style="fill:#fff">' + P.STOPS[i] + '</text>' + (m ? '<text x="' + rx + '" y="184" text-anchor="middle" style="font-weight:700;fill:' + edge + '">' + (m.result === 'normal' ? 'Normal' : m.result === 'person' ? 'Ask a person' : 'Check this') + '</text>' : '');
    });
    s += '<g id="insp"><path d="M-26 206h52v-18h-52zM0 188v-52M-13 120h26v16h-26z" fill="#ffd23f" stroke="#14242e" stroke-width="3" stroke-linejoin="round"/><circle cx="0" cy="128" r="4" fill="#14242e"/><circle cx="-15" cy="214" r="8" fill="#14242e"/><circle cx="15" cy="214" r="8" fill="#14242e"/><path id="beam" d="M0 118l-40-60h80z" fill="#ffd23f" opacity=".45" visibility="hidden"/></g>';
    $('#aisle').innerHTML = s; place(x);
  }
  function place(v) { x = v; $('#insp').setAttribute('transform', 'translate(' + v + ',0)'); }
  function still() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function wait(ms) { return still() ? Promise.resolve() : new Promise(function (f) { setTimeout(f, ms); }); }
  function loop(n) { $('#loop').innerHTML = LOOP.map(function (t, i) { return '<li class="' + (i === n ? 'now' : '') + '">' + t + '</li>'; }).join(''); }
  function go(to, mine) {
    if (still()) { place(to); return Promise.resolve(); }
    var from = x, ms = Math.abs(to - from) * 2.2, t0 = performance.now();
    return new Promise(function (res) { (function tick(now) { if (mine !== token) return res(); var f = Math.min(1, Math.max(0, (now - t0) / ms)); place(from + (to - from) * f); if (f < 1) requestAnimationFrame(tick); else res(); })(t0); });
  }
  function show(r) { return r.kind === 'inlet' || r.kind === 'rise' ? r.value + ' °C' : r.value; }
  function table(rows) {
    $('#readings').innerHTML = '<thead><tr><th>Rack</th><th>Reading</th><th>Value</th><th>Confidence</th><th>Result</th></tr></thead><tbody>' + (rows.length ? rows.map(function (o) { return '<tr class="' + o.j.result + '"><td>' + P.STOPS[o.r.stop] + '</td><td>' + o.r.what + '</td><td>' + show(o.r) + '</td><td>' + o.r.conf.toFixed(2) + (o.j.retried ? ', then ' + o.r.conf2.toFixed(2) : '') + '</td><td>' + o.j.text + '</td></tr>'; }).join('') : '<tr><td colspan="5">No readings yet. Start the patrol.</td></tr>') + '</tbody>';
  }
  function reset() { token++; x = HOME; draw([]); loop(-1); table([]); $('#triage').innerHTML = ''; $('#patrol-msg').textContent = 'Readings are simulated.'; $('#patrol-go').disabled = false; }
  function choose(k) { id = k; document.querySelectorAll('#patrols button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.patrol === k); }); reset(); }
  async function start() {
    reset(); var mine = token, all = P.patrol(id, window.Lab.getState()), rows = [], marks = [];
    $('#patrol-go').disabled = true;
    for (var i = 0; i < 4; i++) {
      loop(0); $('#patrol-msg').textContent = 'Driving to: ' + P.STOPS[i] + '.'; await go(X[i], mine); if (mine !== token) return;
      loop(1); await wait(250); loop(2); $('#beam').setAttribute('visibility', 'visible'); await wait(500); if (mine !== token) return;
      loop(3);
      all.filter(function (r) { return r.stop === i; }).forEach(function (r) { var j = P.judge(r); rows.push({ r: r, j: j }); marks[i] = marks[i] || { result: 'normal', lights: [] }; if (r.kind === 'light') marks[i].lights.push(r.value); if (j.result !== 'normal' && marks[i].result !== 'attention') marks[i].result = j.result; });
      draw(marks); table(rows); await wait(350); if (mine !== token) return;
    }
    loop(4); await go(HOME, mine); if (mine !== token) return;
    var odd = rows.filter(function (o) { return o.j.result !== 'normal'; });
    table(odd.concat(rows.filter(function (o) { return o.j.result === 'normal'; })));
    $('#patrol-msg').textContent = 'Report uploaded. ' + rows.length + ' readings, ' + odd.length + ' to look at.';
    $('#patrol-go').disabled = false; triage();
  }
  function triage() {
    var p = P.PATROLS[id], t = $('#triage');
    if (!p) { t.innerHTML = '<h2>Current network lab</h2><p>This patrol used the live state of the lab, including any open case or repair. Use the readings as evidence.</p><button type="button" data-open="lab" data-to=".bench">Back to the network lab</button>'; return; }
    t.innerHTML = '<h2>Your decision</h2><p>' + p.q + '</p><div class="answers">' + p.a.map(function (a, i) { return '<button type="button" data-ans="' + i + '">' + a[0] + '</button>'; }).join('') + '</div><div id="tri-out"></div>';
  }
  function init() {
    $('#patrols').innerHTML = Object.keys(P.PATROLS).map(function (k) { return '<button type="button" data-patrol="' + k + '">' + P.PATROLS[k].name + '</button>'; }).join('') + '<button type="button" data-patrol="live">Current network lab</button>';
    $('#patrols').onclick = function (e) { if (e.target.dataset.patrol) choose(e.target.dataset.patrol); };
    $('#patrol-go').onclick = start;
    $('#triage').onclick = function (e) {
      if (!e.target.dataset.ans) return; var p = P.PATROLS[id], a = p.a[+e.target.dataset.ans];
      $('#tri-out').innerHTML = '<p class="verdict ' + (a[1] ? 'pass' : 'fail') + '">' + a[2] + '</p>' + (a[1] && p.open ? '<button type="button" data-open="' + p.open + '">' + (p.open === 'rack' ? 'Practise the repair' : 'Practise with optics') + '</button>' : '');
    };
    choose('idle');
  }
  window.Inspector = { init: init };
})();
