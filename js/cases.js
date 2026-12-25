/*
 * Case logic. Works out which causes still fit the evidence, and which check separates them best.
 * It does this by running each check against every fault and comparing the output,
 * so the advice always agrees with the simulator.
 */
(function (root) {
  'use strict';
  var E = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : root.Engine;
  var IDS = Object.keys(E.FAULTS), TOOL_IDS = Object.keys(E.TOOLS);

  var INFO = {
    dns: { level: 'Starter', title: 'The robot drives, but sees nothing', rule: 'A lookup that answers can still be wrong. Compare the answer with the address you expect.', prevent: 'Keep DNS records in version control, and alert when the record does not match the VIP.' },
    vlan: { level: 'Starter', title: 'Lost after a switch tidy-up', rule: 'A 169.254.x.x address means that no DHCP reply arrived. Check the switch port before you blame the server.', prevent: 'Label the port, describe it in the switch config, and compare the config before and after each change.' },
    optic: { level: 'Starter', title: 'Everyone lost it after a part swap', rule: 'An address on the screen does not prove a working path. A robot keeps its lease when the uplink is down.', prevent: 'Check wavelength and fibre type at both ends before a swap, and keep a matched spare pair.' },
    gpu: { level: 'Starter', title: 'Still working, but an alarm is on', rule: 'Redundancy hides faults. Users see nothing until the second server fails.', prevent: 'Alert on the number of healthy servers, as well as on failed requests.' },
    pool: { level: 'Medium', title: 'An instant error for every robot', rule: 'A fast error is good news. Something answered, so everything before it works.', prevent: 'Roll out new model versions to one server at a time.' },
    pool50: { level: 'Medium', title: 'One robot cannot rejoin', rule: 'Two causes can look the same on the device. The DHCP log tells you whether the request arrived.', prevent: 'Give tablets their own network, and alert when the pool is 80% full.' },
    cert: { level: 'Medium', title: 'It stopped at midnight', rule: 'When nothing changed, look for something that expired.', prevent: 'Renew certificates automatically, and alert 30 days before they expire.' },
    fw: { level: 'Hard', title: 'Ping works, so is the network fine?', rule: 'Ping tests ICMP. Test the port that the application uses.', prevent: 'After each firewall change, test every documented flow by port.' },
    mtu: { level: 'Hard', title: 'Small requests work, images hang', rule: 'If small transfers work and large ones hang, test full-size packets.', prevent: 'Include a full-size ping in the test plan for every router change, and do not block ICMP "fragmentation needed".' },
    gray: { level: 'Hard', title: 'Green dashboard, flickering detections', rule: 'Do not trust a health check until you know what it tests.', prevent: 'Make the health check run a small inference, and count failed requests for each server.' }
  };
  var ORDER = ['dns', 'vlan', 'optic', 'gpu', 'pool', 'pool50', 'cert', 'fw', 'mtu', 'gray'];

  var cache = {};
  function output(tool, fault) { var k = tool + '|' + fault; return cache[k] || (cache[k] = E.TOOLS[tool].run(E.withFault(fault)).text); }

  /* seen: [{tool, text}] collected before any setting was changed. */
  function fits(seen) { return IDS.filter(function (f) { return seen.every(function (o) { return output(o.tool, f) === o.text; }); }); }

  /* The check that leaves the fewest causes on average. Ties go to the quicker check. */
  function best(causes, usedTools) {
    var pick = null;
    TOOL_IDS.forEach(function (t) {
      if (usedTools.indexOf(t) >= 0) return;
      var groups = {}; causes.forEach(function (f) { var o = output(t, f); groups[o] = (groups[o] || 0) + 1; });
      var left = 0; Object.keys(groups).forEach(function (g) { left += groups[g] * groups[g] / causes.length; });
      if (left < causes.length && (!pick || left < pick.left - 1e-9 || (Math.abs(left - pick.left) < 1e-9 && E.TOOLS[t].mins < E.TOOLS[pick.tool].mins))) pick = { tool: t, left: left, groups: Object.keys(groups).length };
    });
    return pick;
  }
  function route(fault) {
    var left = IDS, used = [], b;
    while (left.length > 1 && (b = best(left, used))) { used.push(b.tool); left = left.filter(function (f) { return output(b.tool, f) === output(b.tool, fault); }); }
    return used;
  }
  var api = { INFO: INFO, ORDER: ORDER, fits: fits, best: best, route: route, output: output };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Cases = api;
})(typeof window !== 'undefined' ? window : this);
