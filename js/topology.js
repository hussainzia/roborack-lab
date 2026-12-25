/* Draws the network diagram and animates the packet marker. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var POS = { robot: [75, 220], ap: [205, 220], sw1: [385, 220], r1: [640, 220], fw1: [780, 220], sw2: [920, 220], inspect: [640, 338], lb1: [920, 80], svc1: [920, 350], gpu1: [1100, 120], gpu2: [1100, 320] };
  var DEV = {
    robot: { id: 'robot-07', sub: '10.40.0.23', name: 'Robot', role: 'Captures camera frames and acts on the detections. It drives, avoids collisions and performs an emergency stop with its own onboard controller and sensors, so it can always stop safely, even with no network.', where: 'VLAN 10. Address from DHCP: 10.40.0.23/26', layer: 'All layers, as the client' },
    ap: { id: 'AP1', sub: '10.40.0.2', name: 'Wireless access point', role: 'Bridges Wi-Fi frames to Ethernet. It is powered by PoE+ over the same cable that carries the data.', where: 'VLAN 10. DHCP reservation: 10.40.0.2. This lab has one SSID on an access port. In production I would use a trunk and manage the AP in VLAN 30.', layer: 'Layers 1 and 2' },
    sw1: { id: 'SW1', sub: 'access switch', name: 'Access switch', role: 'Forwards frames by MAC address and keeps VLANs apart. Port Gi1/0/12 is an access port in VLAN 10. The uplink is an 802.1Q trunk.', where: 'Warehouse network room. Management address 10.40.0.98, static', layer: 'Layer 2' },
    r1: { id: 'R1', sub: 'router', name: 'Router', role: 'Holds the gateway address for all three VLANs and routes between them. It also relays DHCP broadcasts from robots to svc1. An access list here keeps robots out of the management VLAN.', where: 'Gateways 10.40.0.1, 10.40.0.65 and 10.40.0.97, static', layer: 'Layer 3' },
    fw1: { id: 'FW1', sub: 'firewall', name: 'Firewall', role: 'Allows only what robots need: TCP 443 to the VIP, DNS and DHCP to svc1. It tracks connections, so replies are allowed automatically. Everything else is dropped. It runs in transparent mode, so it is not a routing hop.', where: 'Between R1 and the server rack. Management address 10.40.0.100, static', layer: 'Layers 3 and 4 for policy, connected at layer 2' },
    sw2: { id: 'SW2', sub: 'rack switch', name: 'Rack switch', role: 'Connects the devices in the server rack to each other and to the firewall.', where: 'Server rack. Management address 10.40.0.99, static', layer: 'Layer 2' },
    lb1: { id: 'LB1', sub: 'VIP 10.40.0.70', name: 'Load balancer', role: 'Gives robots one address for the service. It checks the health of each GPU server, sends each request to one that passes, and can drain a server before maintenance.', where: 'VLAN 20. Own address 10.40.0.69, VIP 10.40.0.70, static', layer: 'Layer 7, as a reverse proxy' },
    svc1: { id: 'svc1', sub: 'DHCP and DNS', name: 'DHCP and DNS server', role: 'Hands out leases to robots and answers name lookups. No camera data goes through it.', where: 'VLAN 20. 10.40.0.66, static', layer: 'Layer 7' },
    inspect: { id: 'inspect-01', sub: 'docks at SW2', name: 'Inspection robot', role: 'Patrols the racks with a camera and a thermal sensor. It reads status lights, labels and temperatures, then reports what differs from the inventory. It works out the readings on board, so it can finish a patrol while the network is down. It never touches the equipment.', where: 'VLAN 30, through its charging dock. 10.40.0.108, DHCP reservation', layer: 'Physical evidence at layer 1' },
    gpu1: { id: 'gpu1', sub: '10.40.0.71', name: 'GPU server 1', role: 'Runs the object-detection model and returns boxes, labels and confidence scores.', where: 'VLAN 20. 10.40.0.71, static. BMC at 10.40.0.102', layer: 'Layer 7' },
    gpu2: { id: 'gpu2', sub: '10.40.0.72', name: 'GPU server 2', role: 'Does the same job as gpu1. Either one can keep the fleet running at lower capacity.', where: 'VLAN 20. 10.40.0.72, static. BMC at 10.40.0.103', layer: 'Layer 7' }
  };
  var CABLES = [['robot', 'ap', 'wifi', 'Wi-Fi'], ['ap', 'sw1', 'cat', '70 m Cat6A'], ['sw1', 'r1', 'os2', '300 m OS2 fibre'], ['r1', 'fw1', 'dac', ''], ['fw1', 'sw2', 'dac', ''], ['sw2', 'lb1', 'dac', ''], ['sw2', 'svc1', 'dac', ''], ['sw2', 'gpu1', 'dac', '2 m DAC'], ['sw2', 'gpu2', 'dac', '']];
  var GLYPH = {
    robot: '<path class="gl" d="M-24 8h48v-14h-34l-6-12h-8z"/><circle class="fillink" cx="-14" cy="13" r="6"/><circle class="fillink" cx="14" cy="13" r="6"/><circle class="fillink" cx="-17" cy="-12" r="2.5"/>',
    ap: '<path class="gl" d="M-18 6h36M-13-4a18 18 0 0 1 26 0M-20-12a28 28 0 0 1 40 0"/><circle class="fillink" cx="0" cy="6" r="4"/>',
    inspect: '<path class="gl" d="M-16 8h32v-8h-32zM0 0v-14M-7-19h14v7h-14z"/><circle class="fillink" cx="-9" cy="13" r="5"/><circle class="fillink" cx="9" cy="13" r="5"/>',
    sw: '<path class="gl" d="M-22-7h36m-8-7 8 7-8 7M22 9h-36m8-7-8 7 8 7"/>',
    r1: '<circle class="gl" r="17"/><path class="gl" d="M-10 0h20M0-10v20M6-4l4 4-4 4M-6-4l-4 4 4 4M-4-6l4-4 4 4M-4 6l4 4 4-4"/>',
    fw1: '<path class="gl" d="M-22-15h44v30h-44zM-22-5h44M-22 5h44M-6-15v10M10-15v10M-14-5v10M2-5v10M-6 5v10M10 5v10"/>',
    lb1: '<path class="gl" d="M-22 0h14M-8 0 14-12M-8 0 14 12M7-14l7 2-3 7M7 14l7-2-3-7"/><circle class="fillink" cx="-8" cy="0" r="4"/>',
    svc1: '<path class="gl" d="M-20-14h40v28h-40zM-12-5h14M-12 4h24"/><circle class="fillink" cx="11" cy="-5" r="2.5"/>',
    gpu: '<path class="gl" d="M-24-12h48v24h-48z"/><circle class="gl" cx="-10" cy="0" r="7"/><circle class="gl" cx="10" cy="0" r="7"/><path class="gl" d="M-16 12v5M-8 12v5M0 12v5"/>'
  };
  GLYPH.sw1 = GLYPH.sw2 = GLYPH.sw; GLYPH.gpu1 = GLYPH.gpu2 = GLYPH.gpu;

  var svg, token = 0;
  function el(n, a, p, t) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); if (t) e.textContent = t; if (p) p.appendChild(e); return e; }
  function line(a, b) { return 'M' + POS[a] + 'L' + POS[b]; }

  function draw(root, onPick) {
    svg = root;
    el('rect', { x: 15, y: 40, width: 455, height: 375, rx: 6, class: 'room' }, svg);
    el('rect', { x: 565, y: 15, width: 620, height: 400, rx: 6, class: 'room' }, svg);
    el('text', { x: 32, y: 68, class: 'roomname' }, svg, 'Warehouse');
    el('text', { x: 582, y: 43, class: 'roomname' }, svg, 'Data centre room');
    el('path', { id: 'route', class: 'route', d: '' }, svg);
    CABLES.forEach(function (c) {
      el('path', { class: 'cable ' + c[2], d: line(c[0], c[1]), 'data-c': c[0] + '-' + c[1] }, svg);
      if (!c[3]) return;
      var a = POS[c[0]], b = POS[c[1]], y = (a[1] + b[1]) / 2, x = (a[0] + b[0]) / 2;
      if (c[2] === 'os2') el('text', { x: 517, y: 205, 'text-anchor': 'middle', class: 'cablename' }, svg, '300 m OS2');
      else if (c[1] === 'gpu1') el('text', { x: 982, y: 306, class: 'cablename' }, svg, c[3]);
      else el('text', { x: x, y: y - 14, 'text-anchor': 'middle', class: 'cablename' }, svg, c[3]);
    });
    Object.keys(POS).forEach(function (k) {
      var p = POS[k], d = DEV[k];
      var g = el('g', { class: 'dev', id: 'dev-' + k, transform: 'translate(' + p + ')', tabindex: 0, role: 'button', 'aria-label': d.name + ', ' + d.id }, svg);
      el('rect', { x: -40, y: -30, width: 80, height: 54, rx: 4, class: 'face' }, g);
      var ic = el('g', { transform: 'translate(0,-3)' }, g); ic.innerHTML = GLYPH[k];
      var w = d.id.length * 9 + 14;
      /* LB1 and svc1 have cables above or below them, so their labels go to the left. */
      var side = k === 'lb1' || k === 'svc1', lx = side ? -50 - w / 2 : 0, ly = side ? -22 : 29;
      el('rect', { x: lx - w / 2, y: ly, width: w, height: 21, rx: 2, class: 'tapebg' }, g);
      el('text', { x: lx, y: ly + 16, 'text-anchor': 'middle', class: 'id' }, g, d.id);
      el('text', { x: side ? -50 : 0, y: ly + 38, 'text-anchor': side ? 'end' : 'middle', class: 'sub' }, g, d.sub);
      g.addEventListener('click', function () { onPick(k); });
      g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(k); } });
    });
    el('text', { x: 32, y: 398, class: 'cablename' }, svg, 'Blue: copper.  Yellow: single-mode fibre.  Dark: direct-attach copper.');
    el('rect', { id: 'packet', class: 'packet', x: -13, y: -9, width: 26, height: 18, rx: 3, transform: 'translate(' + POS.robot + ')' }, svg);
  }

  /* Move the marker along the hop. Resolves when it arrives or is replaced by a newer move. */
  function show(step, ms) {
    var mine = ++token, pts = step.path.map(function (k) { return POS[k]; });
    svg.querySelectorAll('.dev').forEach(function (d) { d.classList.remove('active', 'failed'); });
    var r = svg.querySelector('#route');
    r.setAttribute('d', pts.length > 1 ? 'M' + pts.join('L') : '');
    r.classList.toggle('bad', step.fail);
    var pk = svg.querySelector('#packet'), end = pts[pts.length - 1];
    function place(p) { pk.setAttribute('transform', 'translate(' + p[0] + ',' + (p[1] - 42) + ')'); }
    function arrive() { place(end); svg.querySelector('#dev-' + step.at).classList.add(step.fail ? 'failed' : 'active'); }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !ms || pts.length < 2) { arrive(); return Promise.resolve(true); }
    var len = [0], i;
    for (i = 1; i < pts.length; i++) len[i] = len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return new Promise(function (res) {
      var t0 = performance.now();
      (function tick(now) {
        if (mine !== token) return res(false);
        var f = Math.min(1, Math.max(0, (now - t0) / ms)), at = f * len[len.length - 1], k = 1;
        while (k < len.length - 1 && len[k] < at) k++;
        var u = (at - len[k - 1]) / (len[k] - len[k - 1] || 1);
        place([pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * u, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * u]);
        if (f < 1) requestAnimationFrame(tick); else { arrive(); res(true); }
      })(t0);
    });
  }
  /* Only shows what an operator could see at a glance, so it does not give the fault away. */
  function select(k) { svg.querySelectorAll('.dev').forEach(function (d) { d.classList.toggle('sel', d.id === 'dev-' + k); }); }
  window.Topology = { draw: draw, show: show, select: select, DEV: DEV, POS: POS };
})();
