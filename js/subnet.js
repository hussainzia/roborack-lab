/* IPv4 arithmetic used by the addressing exercise and the network engine. No DOM access. */
(function (root) {
  'use strict';
  function toInt(ip) {
    var p = String(ip).trim().split('.');
    if (p.length !== 4) return null;
    var n = 0;
    for (var i = 0; i < 4; i++) {
      if (!/^\d{1,3}$/.test(p[i]) || +p[i] > 255) return null;
      n = n * 256 + (+p[i]);
    }
    return n;
  }
  function toIp(n) {
    return [Math.floor(n / 16777216) % 256, Math.floor(n / 65536) % 256, Math.floor(n / 256) % 256, n % 256].join('.');
  }
  function size(prefix) { return Math.pow(2, 32 - prefix); }
  function describe(network, prefix) {
    var n = toInt(network), s = size(prefix);
    return {
      network: network, prefix: prefix, cidr: network + '/' + prefix,
      mask: toIp(4294967296 - s), usable: s - 2,
      first: toIp(n + 1), last: toIp(n + s - 2), broadcast: toIp(n + s - 1),
      start: n, end: n + s - 1, aligned: n % s === 0
    };
  }
  function contains(sub, ip) { var n = toInt(ip); return n !== null && n >= sub.start && n <= sub.end; }
  /* Smallest prefix that holds the hosts plus one gateway address. */
  function smallestPrefix(hosts) {
    for (var p = 30; p >= 0; p--) if (size(p) - 2 >= hosts + 1) return p;
  }

  var PARENT = describe('10.40.0.0', 24);
  var NEEDS = [
    { id: 'robots', vlan: 10, name: 'Robots', hosts: 50 },
    { id: 'servers', vlan: 20, name: 'Servers', hosts: 20 },
    { id: 'mgmt', vlan: 30, name: 'Management', hosts: 10 }
  ];
  var PLAN = {
    robots: describe('10.40.0.0', 26),
    servers: describe('10.40.0.64', 27),
    mgmt: describe('10.40.0.96', 28)
  };

  /* entries: {robots:{network,prefix,gateway}, ...}. Any valid plan passes, not only mine. */
  function checkPlan(entries) {
    var rows = {}, good = [];
    NEEDS.forEach(function (need) {
      var e = entries[need.id] || {}, errors = [], notes = [], n = toInt(e.network), d = null;
      if (n === null) errors.push('Enter a dotted-decimal network address, for example 10.40.0.0.');
      else if (!e.prefix) errors.push('Choose a prefix.');
      else {
        d = describe(toIp(n), +e.prefix);
        if (!d.aligned) errors.push(d.network + ' is not a /' + d.prefix + ' boundary. Blocks of ' + size(d.prefix) + ' start at multiples of ' + size(d.prefix) + '.');
        if (d.start < PARENT.start || d.end > PARENT.end) errors.push('This block falls outside 10.40.0.0/24.');
        if (d.usable < need.hosts + 1) errors.push('A /' + d.prefix + ' has ' + d.usable + ' usable addresses. This group needs ' + (need.hosts + 1) + ' (' + need.hosts + ' hosts plus a gateway).');
        else if (d.prefix < smallestPrefix(need.hosts)) notes.push('It fits, but a /' + smallestPrefix(need.hosts) + ' is the smallest block that holds ' + (need.hosts + 1) + ' addresses.');
        var g = toInt(e.gateway);
        if (g === null) errors.push('Enter a gateway address.');
        else if (g <= d.start || g >= d.end) errors.push('The gateway must be a usable address inside the block, not the network or broadcast address.');
      }
      rows[need.id] = { errors: errors, notes: notes, subnet: d };
      if (d && d.aligned) good.push({ id: need.id, name: need.name, d: d });
    });
    for (var i = 0; i < good.length; i++) for (var j = i + 1; j < good.length; j++) {
      if (good[i].d.start <= good[j].d.end && good[j].d.start <= good[i].d.end) {
        rows[good[i].id].errors.push('Overlaps with ' + good[j].name + ' (' + good[j].d.cidr + ').');
        rows[good[j].id].errors.push('Overlaps with ' + good[i].name + ' (' + good[i].d.cidr + ').');
      }
    }
    var ok = NEEDS.every(function (n) { return rows[n.id].errors.length === 0; });
    return { ok: ok, rows: rows };
  }

  var api = { toInt: toInt, toIp: toIp, size: size, describe: describe, contains: contains, smallestPrefix: smallestPrefix, PARENT: PARENT, NEEDS: NEEDS, PLAN: PLAN, checkPlan: checkPlan };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Subnet = api;
})(typeof window !== 'undefined' ? window : this);
