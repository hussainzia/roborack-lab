/* Network lab view: guided demo, trace, faults, diagnostics and fixes. */
(function () {
  'use strict';
  var E = window.Engine, T = window.Topology, $ = function (s) { return document.querySelector(s); };
  var K = window.Cases, F = window.Floor;
  var state = E.healthy(), fault = null, hidden = false, used = [], seen = [], mins = 0, solved = false, closed = false, changes = [], names = false,
     steps = [], pos = 0, runId = 0;
  var PHASES = [['dhcp', 'DHCP lease'], ['dns', 'DNS lookup'], ['request', 'Inference request'], ['response', 'Response']];

  /* ---- camera scene ---- */
  function scene(status) {
    var box = function (x, y, w, h, t) { return '<g><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="none" stroke="#ffd23f" stroke-width="3"/><rect x="' + x + '" y="' + (y - 19) + '" width="' + (t.length * 6.5 + 10) + '" height="19" fill="#ffd23f"/><text x="' + (x + 5) + '" y="' + (y - 5) + '" font-size="14" font-weight="700" fill="#14242e" font-family="Barlow Semi Condensed,sans-serif">' + t + '</text></g>'; };
    var s = '<rect width="400" height="240" fill="#8fa3ad"/><path d="M0 240 150 120h100l150 120z" fill="#b7c5cb"/><path d="M196 240 199 120h2l3 120z" fill="#ffd23f"/>';
    [[0, 0, 120, 1], [280, 0, 120, 1]].forEach(function (r) {
      s += '<rect x="' + r[0] + '" y="8" width="120" height="172" fill="#5b707b"/>';
      for (var i = 0; i < 3; i++) s += '<rect x="' + r[0] + '" y="' + (58 + i * 56) + '" width="120" height="6" fill="#d9772b"/>' + '<rect x="' + (r[0] + 10) + '" y="' + (24 + i * 56) + '" width="44" height="34" fill="#c9a26b"/><rect x="' + (r[0] + 64) + '" y="' + (32 + i * 56) + '" width="40" height="26" fill="#b38c58"/>';
    });
    s += '<rect x="140" y="188" width="74" height="8" fill="#7d5a33"/><rect x="146" y="146" width="62" height="42" fill="#c9a26b"/><path d="M177 146v42" stroke="#a37f4d" stroke-width="4"/>';
    s += '<g fill="#14242e"><circle cx="246" cy="112" r="8"/><rect x="236" y="121" width="20" height="30" rx="4" fill="#e8622a"/><rect x="237" y="150" width="8" height="28"/><rect x="247" y="150" width="8" height="28"/></g>';
    if (status === 'ok') s += box(138, 140, 80, 60, 'pallet 0.96') + box(230, 98, 34, 84, 'person 0.93');
    if (status === 'bad') s += '<rect x="0" y="92" width="400" height="52" fill="#b92c1a"/><text x="200" y="125" text-anchor="middle" font-size="21" font-weight="700" fill="#fff" font-family="Barlow Semi Condensed,sans-serif">No detections received</text>';
    $('#scene').innerHTML = s;
    $('#feed-status').textContent = status === 'ok' ? 'receiving detections' : status === 'bad' ? 'waiting for the inference service' : 'no request sent yet';
    $('#bar-status').textContent = 'Robot 07: ' + (status === 'ok' ? 'receiving detections' : status === 'bad' ? 'no detections' : 'ready');
  }

  /* ---- trace ---- */
  function phaseOf(id) { return PHASES.filter(function (p) { return p[0] === id; })[0][1]; }
  /* The trace would give the answer away, so it stays closed until the cause is named. */
  function locked() { return !!fault && !solved && free && !changes.length; }
  function render(ms) {
    if (locked()) {
      $('#trace-count').textContent = 'Trace closed while the case is open';
      $('#trace-title').textContent = 'Somewhere on this path, the request is lost';
      $('#trace-text').textContent = 'Use the checks below to find out where. The hop-by-hop trace opens again when you name the cause or change a setting.';
      $('.trace').classList.remove('fail'); $('#trace-pkt').innerHTML = '';
      $('#prev').disabled = $('#next').disabled = true;
      document.querySelectorAll('#phases button').forEach(function (b) { b.disabled = true; b.setAttribute('aria-pressed', false); });
      return T.show({ path: ['robot'], at: 'robot', fail: false }, 0);
    }
    var s = steps[pos], n = steps.length;
    $('#trace-count').textContent = phaseOf(s.phase) + ', hop ' + (pos + 1) + ' of ' + n;
    $('#trace-title').textContent = s.title;
    $('#trace-text').textContent = s.text;
    $('.trace').classList.toggle('fail', s.fail);
    $('#trace-pkt').innerHTML = '';
    [['Source', s.pkt.src], ['Destination', s.pkt.dst], ['Traffic', s.pkt.proto], ['VLAN', s.pkt.vlan]].forEach(function (r) {
      var a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = r[0]; b.textContent = r[1]; $('#trace-pkt').append(a, b);
    });
    $('#prev').disabled = pos === 0; $('#next').disabled = pos === n - 1;
    document.querySelectorAll('#phases button').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.phase === s.phase);
      b.disabled = !steps.some(function (x) { return x.phase === b.dataset.phase; });
    });
    return T.show(s, ms);
  }
  function load(phase) {
    steps = E.traceSteps(state);
    var i = steps.findIndex(function (x) { return x.phase === phase; });
    pos = i < 0 ? 0 : i;
  }
  function go(p) { runId++; pos = p; render(500); }

  async function send() {
    var id = ++runId, r = E.infer(state), shut = locked();
    load('request');
    if (shut) render(0);
    else {
      if (!steps.some(function (x) { return x.phase === 'request'; })) pos = steps.length - 1;
      for (var i = pos; i < steps.length; i++) {
        pos = i; await render(420);
        if (id !== runId) return;
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) await new Promise(function (f) { setTimeout(f, 180); });
        if (id !== runId) return;
      }
    }
    E.advance(state, r); scene(r.ok ? 'ok' : 'bad'); F.run(r.ok);
    log('robot-07$ send one camera frame', r.ok ? 'HTTP 200 in ' + r.latency + ' ms, served by ' + r.server + '\n{"detections":[{"label":"pallet","score":0.96},{"label":"person","score":0.93}]}' : shut && !r.http ? 'No result. The robot app does not log why.' : 'Request failed: ' + r.error, r.ok ? (fault === 'gray' && !changes.length ? 'That one worked. Would the next one?' : E.pool(state).length === 1 ? 'Inference works, but only one GPU server is in service.' : 'The robot found the pallet and can carry on.') : 'The robot waits at the dock. It can still drive and stop safely.');
    guide(r.ok ? 'sent-ok' : 'sent-fail');
  }

  /* ---- console ---- */
  function log(cmd, text, hint) {
    var c = $('#console'), d = document.createElement('div'); d.className = 'entry';
    if (!c.querySelector('.entry')) c.innerHTML = '';
    d.innerHTML = '<pre class="tag">[simulated output]</pre><pre class="cmd"></pre><pre class="out"></pre><p class="hint"></p>';
    d.querySelector('.cmd').textContent = cmd; d.querySelector('.out').textContent = text; d.querySelector('.hint').textContent = hint || '';
    c.appendChild(d); c.scrollTop = d.offsetTop - c.offsetTop - 8;
  }
  function clearLog() { $('#console').innerHTML = '<pre class="tag">[simulated output] Run a check to see its result here.</pre>'; }

  /* ---- faults, tools, answers ---- */
  function note(sel, text, cls) { var n = $(sel); n.textContent = text; n.className = 'verdict' + (cls ? ' ' + cls : ''); }
  function label(id) { return E.FAULTS[id].name; }
  function spend(m) { mins += m; drawCase(); }
  function drawCase() {
    $('#casehead').hidden = !fault; if (!fault) return;
    var none = fault === 'gpu', half = fault === 'gray';
    $('#case-title').textContent = (hidden ? 'Hidden case' : K.INFO[fault].title);
    $('#ticket').textContent = 'Ticket: ' + E.FAULTS[fault].ticket;
    $('#clock').textContent = mins + ' min'; $('#late').textContent = none ? '0' : String(Math.round(mins * (half ? 1 : 2)));
    $('#fitcount').textContent = closed ? 'Case closed' : K.fits(seen).length + ' of ' + K.ORDER.length;
  }
  function useTool(id) {
    var t = E.TOOLS[id], r = t.run(state), before = K.fits(seen).length;
    if (used.indexOf(id) < 0) used.push(id);
    document.querySelector('[data-tool=' + id + ']').classList.add('used');
    var line = r.hint;
    if (fault && !closed && !changes.length) {
      if (!seen.some(function (o) { return o.tool === id; })) seen.push({ tool: id, text: r.text, cut: 0 });
      var n = K.fits(seen).length, last = seen[seen.length - 1]; if (last.tool === id && n < before) last.cut = before - n;
      line += before === n ? ' No cause is ruled out by this.' : ' This rules out ' + (before - n) + (before - n === 1 ? ' cause.' : ' causes.');
    }
    log(t.cmd, r.text, line); $('#hint-text').textContent = '';
    if (fault && !closed) spend(t.mins);
    updateReveal(); guide('tool-' + id, r.ok);
    if (id === 'repeat') prove(r.ok);
  }
  function hint() {
    var left = K.fits(seen), b = K.best(left, seen.map(function (o) { return o.tool; }));
    $('#hint-text').textContent = left.length === 1 || !b ? 'Your evidence already points to one cause. Read the results again and name it.' : left.length + ' causes still fit. Try "' + E.TOOLS[b.tool].label + '". Across those causes it can give ' + b.groups + ' different results, so it separates them better than any other check.';
  }
  function prove(ok) {
    if (!fault || closed || !changes.length) return;
    if (!ok) { note('#change-log', 'Some requests still fail, so the case stays open. Undo or correct the last change and test again.', 'fail'); return; }
    if (E.pool(state).length < 2) { note('#change-log', 'Requests work, but only one GPU server is in service. Restore the spare before you close the case.', 'warn'); return; }
    closed = true; solved = true; drawCase(); updateReveal(); debrief(); scene('ok'); F.run(true); guide('closed');
  }
  function debrief() {
    var I = K.INFO[fault], f = E.FAULTS[fault], left = K.ORDER.slice(), best = K.route(fault), D = $('#debrief');
    function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
    var rows = seen.map(function (o) {
      var next = left.filter(function (x) { return K.output(o.tool, x) === o.text; }), out = left.filter(function (x) { return next.indexOf(x) < 0; }); left = next;
      return { tool: E.TOOLS[o.tool].label, out: out.map(label), n: next.length };
    });
    var report = ['INCIDENT REPORT (simulated, RoboRack Lab)', 'Case: ' + I.title, 'Symptom: ' + f.ticket, 'Root cause: ' + f.name, 'Evidence: ' + f.evidence, 'Checks before the change: ' + (rows.map(function (r) { return r.tool; }).join('; ') || 'none'), 'Changes made: ' + changes.join('; '), 'Proof: six camera requests in a row succeeded', 'Time spent: ' + mins + ' simulated minutes', 'Prevention: ' + I.prevent].join('\n');
    D.innerHTML = '<h2>Case closed: ' + f.name + '</h2><p class="big">' + I.rule + '</p><p>' + f.evidence + '</p>' +
      '<h3>What each check told you</h3>' + (rows.length ? '<div class="table-wrap"><table><thead><tr><th>Check</th><th>Ruled out</th><th>Causes left</th></tr></thead><tbody>' + rows.map(function (r) { return '<tr><td>' + r.tool + '</td><td>' + (r.out.join(', ') || 'Nothing new') + '</td><td>' + r.n + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p>You changed a setting before you ran a check. It worked this time. On a real network, a guess can add a second fault.</p>') +
      '<p>You ran ' + rows.length + (rows.length === 1 ? ' check' : ' checks') + ' before the change. If you always take the check that separates the remaining causes best, this case takes ' + best.length + ': ' + best.map(function (t) { return E.TOOLS[t].label.toLowerCase().replace('vip', 'VIP').replace('dns', 'DNS').replace('dhcp', 'DHCP').replace(' ip ', ' IP '); }).join(', then ') + '.</p>' +
      '<h3>Stop it from happening again</h3><p>' + I.prevent + '</p><h3><label for="report">Your incident report</label></h3><textarea id="report" readonly>' + esc(report) + '</textarea><div class="row"><button type="button" id="copy-report">Copy the report</button><button type="button" class="primary" id="next-case">Open the next case</button></div><p id="copied" aria-live="polite"></p>';
    D.hidden = false; D.scrollIntoView();
    $('#copy-report').onclick = function () { window.copyText($('#report').value, $('#copied')); };
    $('#next-case').onclick = function () { setFault(K.ORDER[(K.ORDER.indexOf(fault) + 1) % K.ORDER.length]); $('#casehead').scrollIntoView(); };
  }
  function updateReveal() {
    var n = seen.length, b = $('#reveal'), off = !fault || closed;
    b.disabled = off || n < 3; $('#hint').disabled = off || !!changes.length;
    b.textContent = !fault ? 'Reveal the answer (pick a case first)' : !closed && n < 3 ? 'Reveal the answer (run ' + (3 - n) + ' more ' + (n === 2 ? 'check' : 'checks') + ')' : 'Reveal the answer';
  }
  function drawList() {
    $('#faults').innerHTML = K.ORDER.map(function (k) { return '<button type="button" data-fault="' + k + '" aria-pressed="' + (fault === k && !hidden) + '">' + (names ? label(k) : K.INFO[k].title) + '<span class="lvl">' + K.INFO[k].level + '</span></button>'; }).join('');
  }
  function showFix(id) { $('#fix-kind').value = id || ''; document.querySelectorAll('#fixes form').forEach(function (f) { f.hidden = f.id !== id; }); }
  function setFault(id, hide) {
    runId++; state = E.withFault(id); fault = id; hidden = !!hide; used = []; seen = []; changes = []; mins = 0; solved = false; closed = false;
    guide(id ? 'fault' : 'reset', id);
    document.querySelectorAll('#tools button').forEach(function (b) { b.classList.remove('used'); });
    document.querySelectorAll('#suspects button').forEach(function (b) { b.setAttribute('aria-pressed', false); });
    drawList(); drawCase(); $('#debrief').hidden = true; $('#hint-text').textContent = '';
    note('#verdict', ''); note('#change-log', ''); $('#cause').value = '';
    document.querySelectorAll('#fixes input,#fixes select').forEach(function (e) { e.value = ''; }); showFix('');
    clearLog(); updateReveal(); scene('idle'); F.idle(); load('request');
    if (!steps.some(function (x) { return x.phase === 'request'; })) pos = 0;
    render(0); if (window.Rack) window.Rack.refresh();
  }
  function changed(text) {
    if (fault && !closed) { changes.push(text.replace(/\.$/, '')); spend(5); }
    note('#change-log', text + ' Now prove that it works.');
    load('request'); render(0); updateReveal(); if (window.Rack) window.Rack.refresh(); guide('change');
  }

  /* ---- guided DNS demo ---- */
  var gi = 0, GUIDE = [
    { text: 'Start with a healthy network. Send one camera request and watch it reach a GPU server and come back.', btn: 'Send camera request', run: function () { if (fault) setFault(null); send(); }, done: function (e) { return e === 'sent-ok' && !fault; } },
    { text: 'The pallet is in storage. Now break it: point the service name at an old address.', btn: 'Introduce the DNS fault', run: function () { scripted = true; setFault('dns'); scripted = false; }, done: function (e, x) { return e === 'fault' && x === 'dns'; } },
    { text: 'Send another request. The robot drives to the dock, but it cannot find the pallet.', btn: 'Send camera request', run: send, done: function (e) { return e === 'sent-fail'; } },
    { text: 'Check the nearest thing first. Can the robot reach its gateway?', btn: 'Ping the gateway', at: '.check', run: function () { useTool('ping'); }, done: function (e) { return e === 'tool-ping'; } },
    { text: 'The gateway answers, so Wi-Fi, the switch and the uplink are fine. What address does the service name return?', btn: 'Look up the service name', at: '.check', run: function () { useTool('dns'); }, done: function (e) { return e === 'tool-dns'; } },
    { text: 'DNS says 10.40.0.80, but the load balancer is at 10.40.0.70. Skip DNS and call the VIP directly to prove that the service works.', btn: 'Call the VIP without DNS', at: '.check', run: function () { useTool('vip'); }, done: function (e) { return e === 'tool-vip'; } },
    { text: 'The service works, so the record is the fault. Correct it to 10.40.0.70.', btn: 'Correct the record', at: '#h-fix', run: function () { $('#dns-ip').value = E.IP.vip; showFix('fix-dns'); saveDns(); }, done: function (e) { return e === 'change' && state.dnsRecord === E.IP.vip; } },
    { text: 'Send one more request to prove that the fix worked.', btn: 'Send camera request', run: send, done: function (e) { return e === 'sent-ok'; } },
    { text: 'One good request can be luck. Send six in a row to close the case.', btn: 'Send six requests', at: '#debrief', run: function () { useTool('repeat'); }, done: function (e) { return e === 'closed'; } },
    { text: 'Case closed. You tested the path, the name and the service one at a time. Now try a case without help.', btn: 'Start again', run: function () { setFault(null); }, done: function () { return false; } }
  ];
  /* free is on while the learner works on a fault outside the scripted DNS demo. */
  var free = false, scripted = false;
  function drawGuide() {
    $('#guide-dots').hidden = free;
    if (free) { $('#guide-text').textContent = closed ? 'Case closed. Read the debrief, then open the next case.' : 'Collect evidence, name the cause, change one thing, then prove it with six requests.'; $('#guide-do').textContent = 'Go to the guided demo'; return; }
    $('#guide-dots').innerHTML = GUIDE.slice(0, 9).map(function (_, i) { return '<li class="' + (i < gi ? 'done' : i === gi ? 'now' : '') + '" aria-label="Step ' + (i + 1) + (i < gi ? ', done' : '') + '"></li>'; }).join('');
    $('#guide-text').textContent = GUIDE[gi].text; $('#guide-do').textContent = GUIDE[gi].btn;
  }
  function guide(ev, x) {
    if (ev === 'reset') { gi = 0; free = false; }
    else if (ev === 'fault') { free = hidden || !scripted || x !== 'dns'; gi = 2; }
    else if (!free && GUIDE[gi].done(ev, x)) gi++;
    drawGuide();
  }

  /* ---- fixes ---- */
  function saveDns() {
    var v = $('#dns-ip').value.trim();
    if (window.Subnet.toInt(v) === null) { note('#change-log', 'That is not an IPv4 address. Use four numbers from 0 to 255, for example 10.40.0.70.', 'fail'); return; }
    state.dnsRecord = window.Subnet.toIp(window.Subnet.toInt(v)); changed('A record saved as ' + state.dnsRecord + ' and the robot cache cleared.');
  }

  function pick(k) {
    var d = T.DEV[k]; T.select(k);
    document.querySelectorAll('#dev-list button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.dev === k); });
    $('#dev-info').innerHTML = '<h3>' + d.name + ' (' + d.id + ')</h3><p>' + d.role + '</p><dl><dt>Works at</dt><dd>' + d.layer + '</dd><dt>Address</dt><dd>' + d.where + '</dd></dl>';
  }

  function init() {
    T.draw($('#topo'), pick); F.draw();
    $('#phases').innerHTML = PHASES.map(function (p) { return '<button type="button" data-phase="' + p[0] + '">' + p[1] + '</button>'; }).join('');
    $('#phases').onclick = function (e) { var p = e.target.dataset.phase; if (p && !locked()) { runId++; load(p); render(500); } };
    $('#prev').onclick = function () { go(pos - 1); }; $('#next').onclick = function () { go(pos + 1); }; $('#send').onclick = send;
    $('#faults').onclick = function (e) { var b = e.target.closest('button'); if (b) { setFault(b.dataset.fault); $('#casehead').scrollIntoView(); } };
    $('#random').onclick = function () { setFault(K.ORDER[Math.floor(Math.random() * K.ORDER.length)], true); $('#casehead').scrollIntoView(); };
    $('#show-names').onchange = function (e) { names = e.target.checked; drawList(); };
    $('#suspects').innerHTML = K.ORDER.map(function (k) { return '<button type="button" data-sus="' + k + '" aria-pressed="false">' + label(k) + '</button>'; }).join('');
    $('#suspects').onclick = function (e) { if (e.target.dataset.sus) e.target.setAttribute('aria-pressed', e.target.getAttribute('aria-pressed') !== 'true'); };
    $('#hint').onclick = hint; $('#prove').onclick = function () { if (fault && !changes.length && !closed) note('#change-log', 'You have not changed anything yet, so this counts as evidence.', 'warn'); useTool('repeat'); };
    $('#fix-kind').onchange = function (e) { showFix(e.target.value); };
    $('#tools').innerHTML = Object.keys(E.TOOLS).map(function (k) { return '<button type="button" data-tool="' + k + '">' + E.TOOLS[k].label + ' <span class="mins">' + E.TOOLS[k].mins + ' min</span></button>'; }).join('');
    $('#tools').onclick = function (e) { var b = e.target.closest('button'); if (b) useTool(b.dataset.tool); };
    $('#cause').innerHTML = '<option value="">Choose one</option><option value="none">Nothing is wrong</option>' + K.ORDER.map(function (k) { return '<option value="' + k + '">' + E.FAULTS[k].name + '</option>'; }).join('');
    $('#diagnose').onsubmit = function (e) {
      e.preventDefault(); var v = $('#cause').value; if (!v) return note('#verdict', 'Choose a cause first.', 'warn');
      if (!fault) return note('#verdict', v === 'none' ? 'Correct. The network has no fault right now.' : 'No case is open. Pick one first.', v === 'none' ? 'pass' : 'warn');
      if (v === fault) {
        var x = document.querySelector('[data-sus=' + fault + ']').getAttribute('aria-pressed') === 'true', n = K.fits(seen).length;
        solved = true; note('#verdict', 'Correct. ' + E.FAULTS[fault].evidence + (x ? ' You had crossed this one out, so look again at the check that misled you.' : '') + (n > 1 && !changes.length ? ' Your evidence still allowed ' + (n - 1) + (n === 2 ? ' other cause' : ' other causes') + ', so part of that was a guess.' : ''), 'pass'); load('request'); render(0); return;
      }
      var clash = v !== 'none' && seen.filter(function (o) { return K.output(o.tool, v) !== o.text; })[0];
      note('#verdict', clash ? 'Not that one. "' + E.TOOLS[clash.tool].label + '" would show something different if that were the cause.' : 'Not that one, although nothing you have run rules it out yet. Collect more evidence.', 'fail');
    };
    $('#reveal').onclick = function () { var f = E.FAULTS[fault]; solved = true; note('#verdict', f.name + '. ' + f.evidence + ' Fix: ' + f.fix, 'pass'); load('request'); render(0); };
    $('#fix-dns').onsubmit = function (e) { e.preventDefault(); saveDns(); };
    $('#fix-vlan').onsubmit = function (e) { e.preventDefault(); if (!$('#vlan-sel').value) return note('#change-log', 'Choose a VLAN first.', 'warn'); state.apPortVlan = +$('#vlan-sel').value; changed('Port Gi1/0/12 is now in VLAN ' + state.apPortVlan + '. The robot asked for a new lease.'); };
    $('#fix-optic').onsubmit = function (e) { e.preventDefault(); if (!$('#optic-sel').value) return note('#change-log', 'Choose a module first.', 'warn'); state.opticR1 = $('#optic-sel').value; changed('R1 now has a 10GBASE-' + state.opticR1 + ' module in Te0/0/0.'); };
    document.querySelectorAll('[data-restart]').forEach(function (b) { b.onclick = function () { var g = state.gpu[b.dataset.restart]; if (g.power !== 'on') return note('#change-log', b.dataset.restart + ' is powered off for maintenance. Finish that work first.', 'warn'); g.service = 'ok'; changed('Inference service restarted on ' + b.dataset.restart + '. Health checks pass.'); }; });
    $('#fix-dhcp').onsubmit = function (e) { e.preventDefault(); var had = state.strayLeases; state.leases -= had; state.strayLeases = 0; changed(had ? 'Released ' + had + ' tablet leases. The robot asked for a new lease.' : 'No tablets held a lease, so nothing changed.'); };
    $('#fix-fw').onsubmit = function (e) { e.preventDefault(); state.httpsRule = 'allow'; changed('FW1 now allows TCP 443 from robots to the VIP.'); };
    $('#fix-mtu').onsubmit = function (e) { e.preventDefault(); var v = $('#mtu-sel').value; if (!v) return note('#change-log', 'Choose an MTU first.', 'warn'); state.linkMtu = +v; changed('MTU on the R1 port set to ' + v + '.'); };
    $('#fix-cert').onsubmit = function (e) { e.preventDefault(); state.certValid = true; changed('New certificate installed on LB1.'); };
    $('#reset').onclick = function () { setFault(null); };
    $('#guide-do').onclick = function () {
      if (free) { setFault(null); $('.board').scrollIntoView(); return; }
      var g = GUIDE[gi]; g.run();
      $(g.at || '.board').scrollIntoView();
    };
    $('#dev-list').innerHTML = Object.keys(T.DEV).map(function (k) { return '<button type="button" data-dev="' + k + '">' + T.DEV[k].name + '</button>'; }).join('');
    $('#dev-list').onclick = function (e) { if (e.target.dataset.dev) pick(e.target.dataset.dev); };
    setFault(null); pick('robot');
  }
  window.Lab = { log: log, init: init, open: function (id) { setFault(id); $('#casehead').scrollIntoView(); }, getState: function () { return state; }, refresh: function () { load('request'); render(0); }, showPhase: function (p) { runId++; load(p); render(500); } };
})();
