/* Cabling view: three links to equip and the connector drawings. */
(function () {
  'use strict';
  var C = window.Cabling, $ = function (s) { return document.querySelector(s); };
  var WIRE = { cat5e: 'var(--copper)', cat6: 'var(--copper)', cat6a: 'var(--copper)', dac: 'var(--dac)', om3: 'var(--om4)', om4: 'var(--om4)', os2: 'var(--os2)' };
  function opts(o) { return '<option value="">Choose</option>' + Object.keys(o).map(function (k) { return '<option value="' + k + '">' + (o[k].name || o[k]) + '</option>'; }).join(''); }
  function field(id, k, label, o) { return '<div><label for="' + id + '-' + k + '">' + label + '</label><select id="' + id + '-' + k + '" data-k="' + k + '">' + opts(o) + '</select></div>'; }
  function keys(id) { return ['medium', 'connector', 'opticA', 'opticB'].concat(id === 'ap' ? ['power'] : []); }
  function read(id) { var s = {}; keys(id).forEach(function (k) { s[k] = $('#' + id + '-' + k).value; }); return s; }
  function wire(id) { var m = $('#' + id + '-medium').value; $('#link-' + id + ' .wire').style.setProperty('--w', WIRE[m] || 'var(--rule)'); }
  function test(id) {
    var s = read(id), out = $('#out-' + id), miss = keys(id).some(function (k) { return !s[k]; });
    if (miss) { out.innerHTML = '<p class="verdict warn">Choose an option in every list first.</p>'; return; }
    var r = C.checkLink(id, s), L = C.LINKS[id], best = keys(id).every(function (k) { return s[k] === L.best[k]; });
    out.innerHTML = '<p class="verdict ' + r.status + '"><b>' + (r.status === 'pass' ? (best ? 'This is the link I recommend.' : 'This link works.') : r.status === 'warn' ? 'This can work, with a caveat.' : 'This link will not meet the target.') + '</b>' + (best ? ' ' + L.why : '') + '</p><ul class="findings">' + r.findings.map(function (f) { return '<li class="' + f.level + '">' + f.text + '</li>'; }).join('') + '</ul>';
  }
  var K = 'fill="#fff" stroke="#14242e" stroke-width="2.5" stroke-linejoin="round"', GOLD = 'stroke="#c08a00" stroke-width="3"';
  var CONN = [
    ['RJ45', 'Copper twisted pair. Eight contacts and a plastic latch. Used for the access point, and it carries PoE.', '<path ' + K + ' d="M20 14h70v56H20zM90 24h40v36H90z"/><path ' + K + ' d="M34 14v-8h40v8"/><path ' + GOLD + ' d="M26 22h16M26 28h16M26 34h16M26 40h16M26 46h16M26 52h16M26 58h16M26 64h16"/>'],
    ['LC duplex', 'Two small fibre connectors clipped together, one to transmit and one to receive. Used by most SFP and SFP+ optics.', '<path ' + K + ' d="M40 10h56v26H40zM40 48h56v26H40zM96 17h40v12H96zM96 55h40v12H96zM74 36h12v12H74z"/><path ' + K + ' d="M16 18h24v10H16zM16 56h24v10H16z"/><circle cx="16" cy="23" r="3"/><circle cx="16" cy="61" r="3"/>'],
    ['MPO-12', 'Twelve fibres in one row in a single connector. Used by parallel optics such as 100GBASE-SR4.', '<path ' + K + ' d="M22 16h74v52H22zM96 28h42v28H96z"/><path ' + K + ' d="M32 30h54v24H32z"/><path stroke="#138d8d" stroke-width="3" stroke-linecap="round" stroke-dasharray=".1 4.2" d="M36 42h47"/><path ' + K + ' d="M50 16v-6h18v6"/>'],
    ['SFP+ direct attach', 'A copper cable with a module fixed to each end. No separate transceivers. Used inside one rack.', '<path ' + K + ' d="M12 26h66v32H12zM78 32h14v20H78z"/><path fill="none" stroke="#3b4a53" stroke-width="8" d="M92 42h50"/><path ' + GOLD + ' d="M18 34h14M18 42h14M18 50h14"/>']
  ];
  function init() {
    $('#links').innerHTML = Object.keys(C.LINKS).map(function (id) {
      var L = C.LINKS[id];
      return '<section class="link" id="link-' + id + '"><header><h2>' + L.title + '</h2><p>' + L.metres + ' m, target ' + L.speed + ' Gb/s' + (L.needsW ? ', access point needs ' + L.needsW + ' W over PoE' : '') + '. ' + L.ports + '.</p></header>' +
        '<div class="run"><span class="tape">' + L.a + '</span><div class="wire" style="--w:var(--rule)"><span>' + L.metres + ' m</span></div><span class="tape">' + L.b + '</span></div>' +
        '<div class="picks">' + field(id, 'medium', 'Cable', C.MEDIA) + field(id, 'connector', 'Connector', C.CONNECTORS) + field(id, 'opticA', 'Transceiver at ' + L.a, C.OPTICS) + field(id, 'opticB', 'Transceiver at ' + L.b, C.OPTICS) + (id === 'ap' ? field(id, 'power', 'Power', C.POWER) : '') + '</div>' +
        '<div class="row"><button type="button" class="primary" data-test="' + id + '">Test this link</button><button type="button" data-best="' + id + '">Show my recommendation</button></div><div id="out-' + id + '" aria-live="polite"></div></section>';
    }).join('');
    $('#links').onclick = function (e) {
      var t = e.target.dataset.test, b = e.target.dataset.best;
      if (b) { keys(b).forEach(function (k) { $('#' + b + '-' + k).value = C.LINKS[b].best[k]; }); wire(b); test(b); }
      if (t) test(t);
    };
    $('#links').onchange = function (e) { var id = e.target.id.split('-')[0]; wire(id); $('#out-' + id).innerHTML = ''; };
    $('#connectors').innerHTML = CONN.map(function (c) { return '<div><svg viewBox="0 0 150 84" aria-hidden="true">' + c[2] + '</svg><h3>' + c[0] + '</h3><p>' + c[1] + '</p></div>'; }).join('');
  }
  window.Links = { init: init };
})();
