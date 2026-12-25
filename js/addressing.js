/* Addressing view: the exercise, the address strip and the reference tables. */
(function () {
  'use strict';
  var S = window.Subnet, $ = function (s) { return document.querySelector(s); };
  var COLOR = { robots: 'var(--v10)', servers: 'var(--v20)', mgmt: 'var(--v30)' };
  function read() {
    var o = {}; S.NEEDS.forEach(function (n) { o[n.id] = { network: $('#net-' + n.id).value, prefix: $('#pre-' + n.id).value, gateway: $('#gw-' + n.id).value }; }); return o;
  }
  function strip() {
    var e = read(), drawn = [], html = '';
    S.NEEDS.forEach(function (n) {
      var i = S.toInt(e[n.id].network); if (i === null || !e[n.id].prefix) return;
      var d = S.describe(S.toIp(i), +e[n.id].prefix); if (d.start < S.PARENT.start || d.start > S.PARENT.end) return;
      var clash = !d.aligned || d.end > S.PARENT.end || drawn.some(function (x) { return x.start <= d.end && d.start <= x.end; }); drawn.push(d);
      html += '<div class="' + (clash ? 'bad' : '') + '" style="left:' + (d.start - S.PARENT.start) / 2.56 + '%;width:' + S.size(d.prefix) / 2.56 + '%;background:' + COLOR[n.id] + '">' + (d.prefix <= 27 ? n.name + '<br>' : '') + '/' + d.prefix + '</div>';
    });
    $('#strip').innerHTML = html;
    $('#strip').setAttribute('aria-label', drawn.length ? 'Blocks placed: ' + drawn.map(function (d) { return d.cidr; }).join(', ') : 'No blocks placed yet');
  }
  function clear() {
    $('#plan-form').reset(); document.querySelectorAll('.msg').forEach(function (m) { m.innerHTML = ''; });
    $('#plan-result').textContent = ''; $('#plan-result').className = 'verdict'; strip();
  }
  function check(e) {
    e.preventDefault(); var r = S.checkPlan(read());
    S.NEEDS.forEach(function (n) {
      var row = r.rows[n.id], m = $('#msg-' + n.id); m.innerHTML = '';
      function add(t, c) { var p = document.createElement('p'); p.className = c; p.textContent = t; m.appendChild(p); }
      row.errors.forEach(function (t) { add(t, 'e'); }); row.notes.forEach(function (t) { add(t, 'n'); });
      if (!row.errors.length) add('Works. Mask ' + row.subnet.mask + ', usable ' + row.subnet.first + ' to ' + row.subnet.last + ', broadcast ' + row.subnet.broadcast + '.', 'g');
    });
    var p = $('#plan-result'); p.className = 'verdict ' + (r.ok ? 'pass' : 'fail');
    p.textContent = r.ok ? 'Your plan works. All three groups fit and nothing overlaps.' : 'The plan has problems. The notes beside each group say what to change.';
  }
  function table(sel, head, rows) {
    $(sel).innerHTML = '<thead><tr>' + head.map(function (h) { return '<th scope="col">' + h + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody>';
  }
  function init() {
    var opts = '<option value="">Choose</option>'; for (var p = 24; p <= 30; p++) opts += '<option value="' + p + '">/' + p + '</option>';
    $('#plan-grid').innerHTML = S.NEEDS.map(function (n) {
      return '<div class="plan-row" style="--c:' + COLOR[n.id] + '"><div class="who"><b>' + n.name + '</b>VLAN ' + n.vlan + ', ' + n.hosts + ' hosts</div>' +
        '<div><label for="net-' + n.id + '">Network address</label><input id="net-' + n.id + '" placeholder="10.40.0." inputmode="decimal" autocomplete="off"></div>' +
        '<div><label for="pre-' + n.id + '">Prefix</label><select id="pre-' + n.id + '">' + opts + '</select></div>' +
        '<div><label for="gw-' + n.id + '">Gateway</label><input id="gw-' + n.id + '" placeholder="10.40.0." inputmode="decimal" autocomplete="off"></div>' +
        '<div class="msg" id="msg-' + n.id + '" aria-live="polite"></div></div>';
    }).join('');
    $('#plan-form').oninput = strip; $('#plan-form').onsubmit = check; $('#plan-clear').onclick = clear;
    var gw = { robots: '10.40.0.1', servers: '10.40.0.65', mgmt: '10.40.0.97' };
    table('#plan-table', ['VLAN', 'Purpose', 'CIDR prefix', 'Subnet mask', 'Network address', 'Usable range', 'Gateway', 'Broadcast'], S.NEEDS.map(function (n) { var d = S.PLAN[n.id]; return [n.vlan, n.name, d.cidr, d.mask, d.network, d.first + ' to ' + d.last, gw[n.id], d.broadcast]; }));
    table('#ledger', ['Device', 'VLAN', 'Address', 'How it is assigned'], [
      ['Robots 01 to 50', 10, '10.40.0.10 to 10.40.0.59', 'DHCP pool, 50 leases'],
      ['AP1', 10, '10.40.0.2', 'DHCP reservation, tied to its MAC address'],
      ['R1 gateways', '10, 20, 30', '10.40.0.1, 10.40.0.65, 10.40.0.97', 'Static'],
      ['svc1 (DHCP and DNS)', 20, '10.40.0.66', 'Static. A DHCP server cannot depend on DHCP'],
      ['LB1', 20, '10.40.0.69, VIP 10.40.0.70', 'Static'],
      ['gpu1 and gpu2', 20, '10.40.0.71 and 10.40.0.72', 'Static'],
      ['SW1, SW2, FW1, LB1 management', 30, '10.40.0.98, .99, .100, .101', 'Static'],
      ['gpu1 and gpu2 BMCs', 30, '10.40.0.102 and 10.40.0.103', 'Static'],
      ['PDU A and PDU B, console server, admin host', 30, '10.40.0.104 to 10.40.0.107', 'Static'],
      ['Inspection robot, at its dock', 30, '10.40.0.108', 'DHCP reservation. It was added later and uses one of the spare addresses']
    ]);
    $('#goto-dhcp').onclick = function () { window.showView('lab'); window.Lab.showPhase('dhcp'); document.querySelector('.board').scrollIntoView(); };
    strip();
  }
  window.Addressing = { init: init };
})();
