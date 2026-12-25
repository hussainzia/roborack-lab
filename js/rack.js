/* Rack view: server parts and the three maintenance scenarios. */
(function () {
  'use strict';
  var M = window.Maintenance, E = window.Engine, $ = function (s) { return document.querySelector(s); };
  var g = 'fill="none" stroke="currentColor" stroke-width="2"';
  var PARTS = {
    drv: { name: 'Storage drives', svg: '<svg viewBox="0 0 60 60"><path ' + g + ' d="M5 4h50v11H5zM5 18h50v11H5zM5 32h50v11H5zM5 46h50v11H5z"/></svg>', role: 'Hold the operating system, the container images and the model files. A camera frame normally never touches them, because the model is already loaded in GPU memory.', fail: 'With RAID 1 or RAID 5 the server keeps running on a degraded array. With RAID 0 the volume is lost.', svc: 'Hot swap only with a hot-plug backplane and a redundant array.' },
    ram: { name: 'RAM', svg: '<svg viewBox="0 0 60 30"><path ' + g + ' d="M4 4h52v18H4zM10 9h8v8h-8zM26 9h8v8h-8zM42 9h8v8h-8zM8 22v4M16 22v4M24 22v4M36 22v4M44 22v4M52 22v4"/></svg>', role: 'Holds requests, decoded images and the results on their way in and out. ECC memory corrects single-bit errors and reports them.', fail: 'Corrected errors come first. An uncorrectable error can crash the service or the whole server.', svc: 'Power down first. DIMMs in this server are not hot-swappable.' },
    cpu: { name: 'CPU', svg: '<svg viewBox="0 0 44 44"><path ' + g + ' d="M9 9h26v26H9zM16 16h12v12H16zM14 3v6M22 3v6M30 3v6M14 35v6M22 35v6M30 35v6M3 14h6M3 22h6M3 30h6M35 14h6M35 22h6M35 30h6"/></svg>', role: 'Runs the operating system and the web service, decodes each JPEG and queues work for the GPU.', fail: 'The server stops. The load balancer health check fails and requests go to the other server.', svc: 'Power down first.' },
    gpu: { name: 'GPU', svg: '<svg viewBox="0 0 90 44"><path ' + g + ' d="M4 4h82v32H4zM10 36v5M18 36v5M26 36v5"/><circle ' + g + ' cx="27" cy="20" r="11"/><circle ' + g + ' cx="62" cy="20" r="11"/></svg>', role: 'Runs the detection model. Thousands of simple calculations happen in parallel, which is why one GPU server can serve many robots.', fail: 'The inference process reports errors and the health check should fail. The server itself may still answer ping.', svc: 'Power down first for PCIe cards.' },
    nic: { name: 'Network interface', svg: '<svg viewBox="0 0 60 34"><path ' + g + ' d="M4 4h52v24H4zM10 11h16v10H10zM34 11h16v10H34z"/></svg>', role: 'Brings the image in and sends the detections out. Its SFP+ port connects to SW2 with a 2 m direct-attach cable.', fail: 'The link goes down and the health check fails, even though the GPU is fine.', svc: 'Power down first to change the card. The cable can be changed while the server runs, after a drain.' },
    psu: { name: 'Power supplies', svg: '<svg viewBox="0 0 60 34"><path ' + g + ' d="M4 4h24v26H4zM32 4h24v26H32zM17 9l-5 8h7l-5 8M45 9l-5 8h7l-5 8"/></svg>', role: 'Two supplies share the load, each fed from a different PDU. They are redundant only if one can carry the server alone.', fail: 'The other supply takes the full load. If it is too small, the server throttles or shuts down.', svc: 'Hot swap only if the supply is hot-plug and the rest can carry the load.' }
  };
  PARTS.ram2 = PARTS.ram;
  function part(k) {
    var p = PARTS[k];
    document.querySelectorAll('#chassis button').forEach(function (b) { b.setAttribute('aria-pressed', PARTS[b.dataset.part] === p); });
    $('#part-info').innerHTML = '<h3>' + p.name + '</h3><p>' + p.role + '</p><dl><dt>If it fails</dt><dd>' + p.fail + '</dd><dt>Service</dt><dd>' + p.svc + '</dd></dl>';
  }

  var scen = 'ram', cfg = JSON.parse(JSON.stringify(M.DEFAULTS)), done = 0, rebuild = null, timer = null, msg = null, touched = false;
  function gpu1() { return window.Lab.getState().gpu.gpu1; }
  function restore() { if (touched) { gpu1().lb = 'ready'; gpu1().power = 'on'; touched = false; window.Lab.refresh(); } }
  function restart() { clearInterval(timer); timer = null; rebuild = null; done = 0; msg = null; restore(); draw(); }
  function list(a) { return '<ul>' + a.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>'; }
  function sel(k, label, opts) { return '<label>' + label + '<select data-k="' + k + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (String(cfg[scen][k]) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>'; }

  function config() {
    if (scen === 'ram') return '';
    if (scen === 'drive') return '<div class="config">' + sel('backplane', 'Drive bay', [['hot', 'Hot-plug backplane'], ['cold', 'Internal bay, not hot-plug']]) + sel('raid', 'Array', [['1', 'RAID 1, 2 drives'], ['5', 'RAID 5, 4 drives'], ['0', 'RAID 0, 2 drives']]) + '</div>';
    return '<div class="config"><label>Peak server load: <output id="load-out">' + cfg.psu.load + ' W</output><input type="range" min="600" max="2600" step="50" value="' + cfg.psu.load + '" data-k="load"></label>' +
      sel('rating', 'Rating per supply', [['1100', '1,100 W'], ['1400', '1,400 W'], ['1800', '1,800 W'], ['2400', '2,400 W']]) + sel('units', 'Supplies fitted', [['2', '2'], ['3', '3'], ['4', '4']]) + sel('hotplug', 'Supply type', [['yes', 'Hot-plug'], ['no', 'Not hot-plug']]) + '</div><div id="power"></div>';
  }
  function power() {
    var k = M.psuCheck(cfg.psu), max = Math.max(k.capacity, k.load) * 1.08;
    return '<p><b>With one supply gone:</b> ' + k.capacity + ' W available, ' + k.load + ' W needed. ' + (k.fits ? k.margin + ' W to spare.' : 'Short by ' + (-k.margin) + ' W.') + '</p><div class="power' + (k.fits ? '' : ' over') + '" role="img" aria-label="Load ' + k.load + ' watts against ' + k.capacity + ' watts"><i style="width:' + k.load / max * 100 + '%"></i><b style="left:' + k.capacity / max * 100 + '%"></b></div><p>The bar is the load and the black line is what the remaining supplies can deliver. Use the rating for your input voltage, because some supplies deliver less on 100 to 120 V.</p>';
  }
  function arrayState() {
    if (scen !== 'drive') return '';
    var p = M.plan('drive', cfg.drive), i = p.steps.findIndex(function (x) { return x.id === 'rebuild' || x.id === 'restore'; });
    var t = done > i ? ['Optimal', 'pass'] : rebuild !== null ? [(cfg.drive.raid === '0' ? 'Restoring ' : 'Rebuilding ') + rebuild + '%', 'warn'] : cfg.drive.raid === '0' ? ['Failed', 'fail'] : ['Degraded', 'warn'];
    return '<span>Array: <span class="pill ' + t[1] + '" id="array-state">' + t[0] + '</span></span>';
  }
  function status() {
    var s = window.Lab.getState(), b = E.backend(s, 'gpu1'), n = E.pool(s).length;
    var off = s.gpu.gpu1.power !== 'on';
    return '<span>gpu1: <span class="pill ' + (b.eligible ? 'pass' : 'warn') + '">' + (off ? 'powered off' : b.status === 'UP' ? 'in service' : b.status === 'DRAIN' ? 'draining, no new requests' : 'unhealthy') + '</span></span><span>Inference: <span class="pill ' + (n === 2 ? 'pass' : n === 1 ? 'warn' : 'fail') + '">' + (n === 2 ? 'available, 2 servers' : n === 1 ? 'available, 1 server' : 'offline') + '</span></span>' + arrayState();
  }
  function draw() {
    var p = M.plan(scen, cfg[scen]), I = M.INFO[scen];
    document.querySelectorAll('#scen-tabs button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.scen === scen); });
    $('#scenario').innerHTML = '<div class="scen"><h3>' + I.title + '</h3>' + config() +
      '<div class="scen-top"><div><b>Symptoms</b>' + list(I.symptoms) + '</div><div><b>Before you start</b>' + list(I.prerequisites) + '</div></div>' +
      '<div class="verdict ' + (p.hot ? 'pass' : 'warn') + '"><b>' + p.headline + '</b><br>' + p.reason + '<br>Service impact: ' + p.impact + '</div>' +
      '<div class="state" id="scen-state" aria-live="polite">' + status() + '</div>' +
      '<ol class="steps">' + p.steps.map(function (s, i) { return '<li class="' + (i < done ? 'done' : '') + '"><div><b>' + s.label + '</b><p>' + s.detail + '</p>' + ((s.id === 'rebuild' || s.id === 'restore') && rebuild !== null && i === done ? '<progress max="100" value="' + rebuild + '"></progress>' : '') + '</div>' + (i < done ? '' : '<button type="button" data-step="' + i + '"' + (timer && i === done ? ' disabled' : '') + '>' + (timer && i === done ? 'Working' : 'Do this') + '</button>') + '</li>'; }).join('') + '</ol>' +
      '<p id="scen-msg" class="verdict ' + (msg ? msg[1] : '') + '" aria-live="polite">' + (msg ? msg[0] : '') + '</p>' +
      '<b>How to verify the repair</b>' + list(I.verify) + '<button type="button" id="scen-restart">Start this job again</button></div>';
    if ($('#power')) $('#power').innerHTML = power();
  }
  function finish(p) { done++; if (done === p.steps.length) msg = ['Job finished. Work through the verification list before you close the ticket.', 'pass']; draw(); }
  function step(i) {
    var p = M.plan(scen, cfg[scen]), s = p.steps[i], S = window.Lab.getState();
    if (timer) { msg = ['Wait for the current step to finish.', 'warn']; return draw(); }
    if (i !== done) { msg = ['Not yet. "' + p.steps[done].label + '" comes first.', 'fail']; return draw(); }
    if ((s.id === 'peer' || s.fx === 'drain') && !E.backend(S, 'gpu2').eligible) { msg = ['Stop. gpu2 is not healthy, so draining gpu1 would take inference offline for every robot. Fix gpu2 in the network lab first.', 'fail']; return draw(); }
    if (s.fx === 'ready' && gpu1().service !== 'ok') { msg = ['gpu1 still fails its health check. Restart its inference service in the network lab first.', 'fail']; return draw(); }
    msg = null;
    if (s.fx) {
      if (s.fx === 'drain') gpu1().lb = 'drain'; if (s.fx === 'off') gpu1().power = 'off'; if (s.fx === 'on') gpu1().power = 'on'; if (s.fx === 'ready') gpu1().lb = 'ready';
      touched = s.fx !== 'ready'; window.Lab.refresh();
    }
    if (s.id === 'rebuild' || s.id === 'restore') {
      rebuild = 0;
      timer = setInterval(function () { rebuild += 5; if (rebuild >= 100) { clearInterval(timer); timer = null; rebuild = null; finish(p); } else { var pr = $('#scenario progress'); if (pr) pr.value = rebuild; $('#scen-state').innerHTML = status(); } }, 200);
      return draw();
    }
    finish(p);
  }
  function init() {
    $('#chassis').innerHTML = ['drv', 'ram', 'cpu', 'ram2', 'gpu', 'nic', 'psu'].map(function (k) { return '<button type="button" data-part="' + k + '" style="grid-area:' + k + '">' + PARTS[k].svg + PARTS[k].name + '</button>'; }).join('');
    $('#chassis').onclick = function (e) { var b = e.target.closest('button'); if (b) part(b.dataset.part); };
    $('#scen-tabs').innerHTML = [['ram', 'Faulty RAM'], ['drive', 'Failed drive'], ['psu', 'Failed power supply']].map(function (x) { return '<button type="button" data-scen="' + x[0] + '">' + x[1] + '</button>'; }).join('');
    $('#scen-tabs').onclick = function (e) { if (e.target.dataset.scen) { scen = e.target.dataset.scen; restart(); } };
    $('#scenario').onclick = function (e) { if (e.target.dataset.step) step(+e.target.dataset.step); if (e.target.id === 'scen-restart') restart(); };
    $('#scenario').oninput = function (e) { if (e.target.type !== 'range') return; cfg.psu.load = +e.target.value; $('#load-out').textContent = e.target.value + ' W'; $('#power').innerHTML = power(); };
    $('#scenario').onchange = function (e) { var k = e.target.dataset.k; if (!k) return; cfg[scen][k] = k === 'load' || k === 'rating' || k === 'units' ? +e.target.value : e.target.value; restart(); var again = $('#scenario [data-k=' + k + ']'); if (again) again.focus(); };
    part('gpu'); draw();
  }
  /* The lab was reset or changed: a job in progress would no longer match the shared state. */
  function refresh() { if (gpu1().lb === 'ready' && gpu1().power === 'on') { touched = false; clearInterval(timer); timer = null; rebuild = null; done = 0; msg = null; } draw(); }
  window.Rack = { init: init, refresh: refresh };
})();
