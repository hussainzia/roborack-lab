/* The warehouse strip: shows what the robot does with a detection, and what happens without one. */
(function () {
  'use strict';
  var HOME = 600, DOCK = 262, BAY = 930, token = 0, moved = 0, x = HOME;
  function $(s) { return document.querySelector(s); }
  function pallet(px, id) { return '<g' + (id ? ' id="' + id + '"' : '') + ' transform="translate(' + px + ',52)"><rect width="38" height="28" fill="#c9a26b"/><path d="M19 0v28" stroke="#a37f4d" stroke-width="3"/><path d="M0 28h38v4H0zM2 32h6v5H2zM16 32h6v5h-6zM30 32h6v5h-6z" fill="#7d5a33"/></g>'; }
  function draw() {
    var s = '<rect y="89" width="1200" height="5" fill="#bccad1"/><rect x="16" y="8" width="190" height="81" fill="#dfe6e9"/><text x="26" y="28">Receiving dock</text>' + pallet(30) + pallet(76) + pallet(122);
    s += '<rect x="986" y="8" width="198" height="81" fill="#5b707b"/><text x="996" y="28" style="fill:#fff">Storage</text><g id="stored"></g>';
    s += '<text x="400" y="113" text-anchor="middle">Find the pallet: needs detections</text><text x="800" y="113" text-anchor="middle">Check that the bay is empty: needs detections</text>';
    s += '<g id="amr"><g id="load" visibility="hidden">' + pallet(-52) + '</g><path d="M-56 87h60" stroke="#14242e" stroke-width="4"/><path d="M4 40h12l6 18h30v24H4z" fill="#ffd23f" stroke="#14242e" stroke-width="3" stroke-linejoin="round"/><circle cx="14" cy="84" r="6" fill="#14242e"/><circle cx="42" cy="84" r="6" fill="#14242e"/><circle cx="10" cy="48" r="3" fill="#14242e"/></g>';
    $('#floor').innerHTML = s; place(HOME);
  }
  function place(v) { x = v; $('#amr').setAttribute('transform', 'translate(' + v + ',0)'); }
  function say(t) { $('#job-status').textContent = t; }
  function stored() { var n = Math.min(moved, 4), s = ''; for (var i = 0; i < n; i++) s += pallet(994 + i * 46); $('#stored').innerHTML = s; }
  function go(to, mine) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { place(to); return Promise.resolve(mine === token); }
    var from = x, ms = Math.abs(to - from) * 2.6, t0 = performance.now();
    return new Promise(function (res) { (function tick(now) { if (mine !== token) return res(false); var f = ms ? Math.min(1, Math.max(0, (now - t0) / ms)) : 1; place(from + (to - from) * f); if (f < 1) requestAnimationFrame(tick); else res(true); })(t0); });
  }
  async function run(ok) {
    var mine = ++token; $('#load').setAttribute('visibility', 'hidden');
    say('Robot 07 is driving to the dock.'); if (!await go(DOCK, mine)) return;
    if (!ok) { say('Robot 07 is waiting at the dock. It cannot find the pallet without detections.'); return; }
    $('#load').setAttribute('visibility', 'visible'); say('Pallet found. Robot 07 is carrying it to storage.'); if (!await go(BAY, mine)) return;
    $('#load').setAttribute('visibility', 'hidden'); moved++; stored(); say('Bay checked and pallet stored. Pallets moved: ' + moved + '.'); go(HOME, mine);
  }
  function idle() { token++; place(HOME); $('#load').setAttribute('visibility', 'hidden'); say('Robot 07 is ready. Send a camera request to start a job.'); }
  window.Floor = { draw: draw, run: run, idle: idle };
})();
